"""Prueba de punta a punta contra Supabase de verdad (etapa 9 del encargo del backend completo).

    cd backend
    docker compose up -d --build backend        (desde la raíz del repo)
    python -m scripts.prueba_supabase           (recorre todo y al final borra lo que creó)
    python -m scripts.prueba_supabase --solo-limpiar

- Crea, por la interfaz de administración de Supabase, 4 usuarios con el correo ya
  confirmado en un dominio inventado (@prueba-scout.mx): dos reclutadores y dos estudiantes.
- Inicia sesión con ellos (comprobantes reales) y recorre el backend que corre en Docker
  (http://localhost:8000): registro de empresa (se verifica sola por dominio), unión del
  segundo reclutador, vacante publicada, registro de estudiantes con CV en Storage,
  corazón, invitación, aplicar (con la copia en Storage), entrevista, agendar, oferta y
  aceptar; el otro estudiante es rechazado; revisa las notificaciones y que las ligas
  temporales abran el PDF.
- Al final SIEMPRE limpia: archivos en Storage, la empresa y los usuarios (lo demás se
  borra en cascada), y comprueba que no quedó nada del dominio de prueba. Sólo toca lo
  que tiene el dominio de prueba.
- Lee de backend/.env: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, SUPABASE_ANON_KEY y
  DATABASE_URL. Nunca imprime llaves, contraseñas ni comprobantes.
"""
import io
import secrets
import sys
import time
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

import httpx
from sqlalchemy import create_engine, text

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))   # para importar app/

from app.archivos import encabezados_de_supabase           # noqa: E402
from app.config import ARCHIVO_ENV, url_para_psycopg2      # noqa: E402

DOMINIO = "prueba-scout.mx"
BACKEND = "http://localhost:8000"


def variables() -> dict[str, str]:
    import os
    valores = {}
    if ARCHIVO_ENV.exists():
        for linea in ARCHIVO_ENV.read_text(encoding="utf-8").splitlines():
            if "=" in linea and not linea.lstrip().startswith("#"):
                k, v = linea.split("=", 1)
                valores[k.strip()] = v.strip().strip('"').strip("'")
    for k in ("SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY", "SUPABASE_ANON_KEY", "DATABASE_URL"):
        if os.environ.get(k):
            valores[k] = os.environ[k]
    faltan = [k for k in ("SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY", "SUPABASE_ANON_KEY", "DATABASE_URL")
              if not valores.get(k)]
    if faltan:
        raise SystemExit("Faltan estas variables en backend/.env: " + ", ".join(faltan))
    valores["SUPABASE_URL"] = valores["SUPABASE_URL"].rstrip("/")
    return valores


class Supabase:
    def __init__(self, v: dict):
        self.url = v["SUPABASE_URL"]
        self.secreta = v["SUPABASE_SERVICE_ROLE_KEY"]
        self.publica = v["SUPABASE_ANON_KEY"]
        self.http = httpx.Client(timeout=30)

    def crear_usuario(self, correo: str, clave: str) -> str:
        r = self.http.post(f"{self.url}/auth/v1/admin/users", headers=encabezados_de_supabase(self.secreta),
                           json={"email": correo, "password": clave, "email_confirm": True})
        if r.status_code >= 300:
            raise RuntimeError(f"No se pudo crear el usuario de prueba ({r.status_code}).")
        return r.json()["id"]

    def iniciar_sesion(self, correo: str, clave: str) -> str:
        r = self.http.post(f"{self.url}/auth/v1/token?grant_type=password",
                           headers=encabezados_de_supabase(self.publica), json={"email": correo, "password": clave})
        if r.status_code >= 300:
            raise RuntimeError(f"No se pudo iniciar sesión con el usuario de prueba ({r.status_code}).")
        return r.json()["access_token"]

    def borrar_usuario(self, usuario_id: str) -> None:
        r = self.http.delete(f"{self.url}/auth/v1/admin/users/{usuario_id}", headers=encabezados_de_supabase(self.secreta))
        if r.status_code not in (200, 204, 404):
            raise RuntimeError(f"No se pudo borrar un usuario de prueba ({r.status_code}).")

    def listar(self, espacio: str, prefijo: str) -> list[str]:
        r = self.http.post(f"{self.url}/storage/v1/object/list/{espacio}", headers=encabezados_de_supabase(self.secreta),
                           json={"prefix": prefijo, "limit": 1000})
        if r.status_code >= 300:
            raise RuntimeError(f"No se pudo listar Storage ({r.status_code}).")
        return [f"{prefijo.rstrip('/')}/{o['name']}" for o in r.json() if o.get("id")]

    def borrar_archivos(self, espacio: str, rutas: list[str]) -> None:
        if rutas:
            r = self.http.request("DELETE", f"{self.url}/storage/v1/object/{espacio}",
                                  headers=encabezados_de_supabase(self.secreta), json={"prefixes": rutas})
            if r.status_code >= 300:
                raise RuntimeError(f"No se pudieron borrar archivos de Storage ({r.status_code}).")


class Backend:
    def __init__(self):
        self.http = httpx.Client(base_url=BACKEND, timeout=60)

    def __call__(self, metodo: str, ruta: str, comprobante: str, esperado: int = 200, **kwargs) -> dict | list | None:
        r = self.http.request(metodo, ruta, headers={"Authorization": f"Bearer {comprobante}"}, **kwargs)
        if r.status_code != esperado:
            cuerpo = r.json().get("error", {}) if r.headers.get("content-type", "").startswith("application/json") else {}
            raise AssertionError(f"{metodo} {ruta}: se esperaba {esperado} y llegó {r.status_code} "
                                 f"({cuerpo.get('tipo')}: {cuerpo.get('mensaje')})")
        return r.json() if r.content else None


def pdf_de_prueba() -> bytes:
    from pypdf import PdfWriter
    escritor = PdfWriter()
    escritor.add_blank_page(width=612, height=792)
    salida = io.BytesIO()
    escritor.write(salida)
    return salida.getvalue()


def paso(texto: str) -> None:
    print(f"  OK {texto}")


def recorrer(sb: Supabase, api: Backend, sufijo: str) -> dict:
    """El camino completo. Devuelve lo que se comprobó."""
    resultado = {}
    r = api.http.get("/health/listo")
    assert r.status_code == 200, "El backend en Docker no está listo (¿docker compose up -d --build backend?)."
    paso(f"backend en Docker listo, base en {r.json()['version']}")
    claves, comprobantes = {}, {}
    for quien in ("reclutador", "reclutador2", "estudiante", "estudiante2"):
        correo = f"{quien}-{sufijo}@{DOMINIO}"
        claves[quien] = secrets.token_urlsafe(24)
        sb.crear_usuario(correo, claves[quien])
        comprobantes[quien] = sb.iniciar_sesion(correo, claves[quien])
    paso("4 usuarios creados en Supabase con correo confirmado; sesión iniciada con comprobantes reales")
    rec, rec2, est, est2 = (comprobantes[k] for k in ("reclutador", "reclutador2", "estudiante", "estudiante2"))

    # Registro de empresa (se verifica sola por dominio) y unión del segundo reclutador.
    dominio = api("GET", "/v1/reclutador/registro/mi-dominio", rec)
    assert dominio["correo_confirmado"] and not dominio["correo_personal"] and dominio["empresa_de_mi_dominio"] is None
    yo = api("POST", "/v1/reclutador/registro", rec, 201, json={
        "cuenta": {"nombre_completo": "Reclutadora de Prueba", "es_mayor_de_edad": True, "acepto_terminos": True},
        "empresa": {"nombre": f"Prueba Scout {sufijo}", "sitio_web": f"https://{DOMINIO}"}})
    assert yo["empresa"]["estado_verificacion"] == "verificada" and yo["papel"] == "administrador"
    yo2 = api("POST", "/v1/reclutador/registro", rec2, 201, json={
        "cuenta": {"nombre_completo": "Segundo Reclutador", "es_mayor_de_edad": True, "acepto_terminos": True}})
    assert yo2["empresa"]["id"] == yo["empresa"]["id"] and yo2["papel"] == "miembro"
    paso("empresa registrada y verificada sola por dominio; el segundo reclutador se unió como miembro")
    resultado["empresa_verificada_por_dominio"] = True

    # Vacante publicada
    v = api("POST", "/v1/reclutador/vacantes", rec, 201, json={
        "titulo": "Analista de Datos (prueba)", "descripcion": "Prueba de punta a punta.", "modalidad": "remoto",
        "tipo": "practicas_profesionales", "fecha_limite": str(date.today() + timedelta(days=20))})
    api("PUT", f"/v1/reclutador/vacantes/{v['id']}/preguntas", rec2, json={"preguntas": [
        {"texto": "¿Puedes empezar en enero?", "tipo": "si_no"}]})
    v = api("POST", f"/v1/reclutador/vacantes/{v['id']}/publicar", rec)
    assert v["estado"] == "activa"
    pregunta = v["preguntas"][0]["id"]
    paso("vacante creada, con pregunta, y publicada")

    # Registro de estudiantes con CV real en Storage
    catalogo = lambda ruta: api("GET", ruta, est)
    universidad = catalogo("/v1/catalogos/universidades?buscar=itam")["elementos"][0]["id"]
    carrera = catalogo("/v1/catalogos/carreras?limite=1")["elementos"][0]["id"]
    area = catalogo("/v1/catalogos/areas-interes")[0]["id"]
    cvs = {}
    for nombre, c in (("Estudiante Uno", est), ("Estudiante Dos", est2)):
        api("POST", "/v1/estudiante/registro", c, 201,
            json={"nombre_completo": nombre, "es_mayor_de_edad": True, "acepto_terminos": True})
        api("PATCH", "/v1/estudiante/perfil", c, json={"universidad_id": universidad, "carrera_id": carrera, "semestre": 7})
        api("PUT", "/v1/estudiante/perfil/areas-interes", c, json={"ids": [area]})
        assert api("POST", "/v1/estudiante/registro/terminar", c)["registro_terminado_en"]
        doc = api("POST", "/v1/estudiante/documentos", c, 201, data={"tipo": "cv"},
                  files={"archivo": ("CV de prueba.pdf", pdf_de_prueba(), "application/pdf")})
        assert doc["es_predeterminado"] and doc["paginas"] == 1
        cvs[nombre] = doc["id"]
        liga = api("GET", f"/v1/estudiante/documentos/{doc['id']}/liga", c)["url"]
        assert httpx.get(liga, timeout=30).content.startswith(b"%PDF")
    paso("dos estudiantes registrados, con su CV real en Storage (la liga temporal abre el PDF)")
    resultado["cv_en_storage"] = True

    # Corazón, invitación (no gasta cupo), aplicar con copia en Storage
    p = api("PUT", f"/v1/estudiante/vacantes/{v['id']}/interes", est, 201, json={"motivo": "Prueba"})
    estudiante_id = api("GET", "/v1/estudiante/yo", est)["id"]
    estudiante2_id = api("GET", "/v1/estudiante/yo", est2)["id"]
    invitado = api("POST", f"/v1/reclutador/vacantes/{v['id']}/invitar", rec2, 201, json={"estudiante_id": estudiante_id})
    assert invitado["id"] == p["id"] and invitado["estado"] == "invitado"
    assert api("GET", "/v1/reclutador/panel", rec)["invitaciones"]["usadas"] == 0
    p2 = api("POST", f"/v1/reclutador/vacantes/{v['id']}/invitar", rec, 201, json={"estudiante_id": estudiante2_id})
    assert api("GET", "/v1/reclutador/panel", rec)["invitaciones"]["usadas"] == 1
    paso("corazón → invitación sin gastar cupo; el segundo estudiante, invitación directa (1 del cupo)")
    pide = api("GET", f"/v1/estudiante/postulaciones/{p['id']}/aplicar", est)
    assert pide["puede_aplicar"]
    aplicada = api("POST", f"/v1/estudiante/postulaciones/{p['id']}/aplicar", est,
                   json={"respuestas": [{"pregunta_id": pregunta, "si_no": True}], "nota_empresa": "Prueba"})
    assert aplicada["estado"] == "aplico"
    detalle = api("GET", f"/v1/reclutador/postulaciones/{p['id']}", rec)
    copia = detalle["documentos"][0]["liga"]["url"]
    assert "postulaciones" in copia and httpx.get(copia, timeout=30).content.startswith(b"%PDF")
    paso("aplicó: el CV se copió en Storage y la liga temporal del reclutador abre el PDF")
    resultado["copia_en_storage"] = True

    # El otro estudiante es rechazado
    api("POST", f"/v1/reclutador/postulaciones/{p2['id']}/rechazar", rec2,
        json={"motivo": "Prueba", "mensaje": "Gracias por participar en la prueba."})
    paso("el segundo estudiante fue rechazado, con mensaje")

    # Entrevista, agendar, oferta y aceptar
    api("PUT", f"/v1/reclutador/postulaciones/{p['id']}/documentos/cv/revision", rec, json={"estado": "aprobado"})
    api("POST", f"/v1/reclutador/postulaciones/{p['id']}/entrevista", rec, 201,
        json={"enlace_agenda": f"https://agenda.{DOMINIO}/30min"})
    cuando = (datetime.now(timezone.utc) + timedelta(days=2)).replace(microsecond=0).isoformat()
    api("POST", f"/v1/estudiante/postulaciones/{p['id']}/entrevista/agendar", est, json={"inicia_en": cuando})
    api("POST", f"/v1/reclutador/postulaciones/{p['id']}/oferta", rec2, 201, json={
        "sueldo_mensual": 15000, "fecha_inicio": str(date.today() + timedelta(days=40)), "duracion_meses": 6,
        "responder_antes_de": str(date.today() + timedelta(days=5))})
    final = api("POST", f"/v1/estudiante/postulaciones/{p['id']}/oferta/aceptar", est)
    assert final["estado"] == "contratado" and final["oferta"]["estado"] == "aceptada"
    historial = [h["estado"] for h in api("GET", f"/v1/reclutador/postulaciones/{p['id']}", rec)["historial"]]
    assert historial == ["interesado", "invitado", "aplico", "entrevista", "oferta", "contratado"], historial
    quienes = {h["estado"]: h["cambiado_por_nombre"] for h in api("GET", f"/v1/reclutador/postulaciones/{p['id']}", rec)["historial"]}
    assert quienes["invitado"] == "Segundo Reclutador" and quienes["aplico"] == "Estudiante Uno"
    paso("entrevista → agendada → oferta → aceptada: contratado, con quién hizo cada cambio en el historial")

    # Notificaciones de cada paso
    def tipos(c):
        return sorted(n["tipo"] for n in api("GET", "/v1/notificaciones?limite=100", c)["elementos"])
    assert tipos(est) == sorted(["invitacion", "entrevista_agendada", "entrevista_agendada", "oferta"]), tipos(est)
    assert tipos(est2) == sorted(["invitacion", "rechazo"]), tipos(est2)
    for c in (rec, rec2):
        assert tipos(c) == sorted(["nueva_aplicacion", "oferta_aceptada"]), tipos(c)
    paso("notificaciones: a cada quien las suyas y nada más")
    resultado["notificaciones"] = True
    resultado["ids"] = {"empresa": yo["empresa"]["id"], "vacante": v["id"], "postulaciones": [p["id"], p2["id"]]}
    return resultado


def limpiar(sb: Supabase, url_base: str) -> dict:
    """Borra TODO lo del dominio de prueba: archivos, empresa(s) y usuarios. Sólo eso."""
    motor = create_engine(url_para_psycopg2(url_base))
    try:
        with motor.connect() as c:
            usuarios = [str(u) for u in c.execute(text("SELECT id FROM auth.users WHERE lower(email) LIKE :d"),
                                                  {"d": f"%@{DOMINIO}"}).scalars()]
            empresas = list(c.execute(text("""
                SELECT DISTINCT e.id FROM empresa e LEFT JOIN reclutador r ON r.empresa_id = e.id
                 WHERE e.dominio_correo = :d OR CAST(r.usuario_id AS text) = ANY(:u)"""),
                {"d": DOMINIO, "u": usuarios}).scalars())
            postulaciones = list(c.execute(text("""
                SELECT p.id FROM postulacion p JOIN vacante v ON v.id = p.vacante_id
                 WHERE v.empresa_id = ANY(:e) OR CAST(p.estudiante_id AS text) = ANY(:u)"""),
                {"e": empresas, "u": usuarios}).scalars())
            rutas_bd = {"documentos": set(), "fotos": set()}
            for (ruta,) in c.execute(text("SELECT ruta FROM documento WHERE CAST(estudiante_id AS text) = ANY(:u) "
                                          "UNION SELECT ruta FROM postulacion_documento WHERE postulacion_id = ANY(:p)"),
                                     {"u": usuarios, "p": postulaciones}):
                rutas_bd["documentos"].add(ruta)
        # Archivos: lo que dice la base y lo que haya en sus carpetas.
        carpetas = ([("documentos", f"estudiantes/{u}/documentos") for u in usuarios]
                    + [("documentos", f"postulaciones/{p}") for p in postulaciones]
                    + [("fotos", f"estudiantes/{u}/{c}") for u in usuarios for c in ("foto", "portada", "proyectos")]
                    + [("fotos", f"empresas/{e}/{c}") for e in empresas for c in ("logo", "portada", "fotos")])
        borrados = 0
        for espacio in ("documentos", "fotos"):
            rutas = set(rutas_bd[espacio])
            for esp, carpeta in carpetas:
                if esp == espacio:
                    rutas |= set(sb.listar(espacio, carpeta))
            sb.borrar_archivos(espacio, sorted(rutas))
            borrados += len(rutas)
        with motor.begin() as c:
            if empresas:
                c.execute(text("DELETE FROM empresa WHERE id = ANY(:e)"), {"e": empresas})
        for u in usuarios:
            sb.borrar_usuario(u)
        # Comprobar que no quedó nada.
        with motor.connect() as c:
            quedan_usuarios = c.execute(text("SELECT count(*) FROM auth.users WHERE lower(email) LIKE :d"),
                                        {"d": f"%@{DOMINIO}"}).scalar_one()
            quedan_empresas = c.execute(text("SELECT count(*) FROM empresa WHERE dominio_correo = :d OR id = ANY(:e)"),
                                        {"d": DOMINIO, "e": empresas}).scalar_one()
            quedan_datos = c.execute(text("SELECT count(*) FROM usuario WHERE CAST(id AS text) = ANY(:u)"),
                                     {"u": usuarios}).scalar_one()
        quedan_archivos = sum(len(sb.listar(esp, carpeta)) for esp, carpeta in carpetas)
    finally:
        motor.dispose()
    return {"usuarios_borrados": len(usuarios), "empresas_borradas": len(empresas), "archivos_borrados": borrados,
            "quedan": {"usuarios": quedan_usuarios, "empresas": quedan_empresas, "filas_de_usuario": quedan_datos,
                       "archivos": quedan_archivos}}


def main(argumentos: list[str]) -> int:
    solo_limpiar = argumentos == ["--solo-limpiar"]
    if argumentos and not solo_limpiar:
        print("Uso: python -m scripts.prueba_supabase [--solo-limpiar]")
        return 2
    v = variables()
    sb = Supabase(v)
    resultado, error = None, None
    if not solo_limpiar:
        print("Prueba de punta a punta contra Supabase:")
        inicio = time.perf_counter()
        try:
            resultado = recorrer(sb, Backend(), secrets.token_hex(3))
            print(f"  Todo bien en {time.perf_counter() - inicio:.0f} s.")
        except Exception as e:                 # se limpia de todos modos
            error = e
            print(f"  FALLÓ: {e}")
    print("Limpieza:")
    limpieza = limpiar(sb, v["DATABASE_URL"])
    print(f"  usuarios borrados: {limpieza['usuarios_borrados']}, empresas: {limpieza['empresas_borradas']}, "
          f"archivos: {limpieza['archivos_borrados']}")
    print(f"  quedan del dominio de prueba: {limpieza['quedan']}")
    if any(limpieza["quedan"].values()):
        print("  FALLÓ: Quedó algo. Vuelve a correr: python -m scripts.prueba_supabase --solo-limpiar")
        return 1
    print("  OK No quedó nada del dominio de prueba.")
    return 1 if error else 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
