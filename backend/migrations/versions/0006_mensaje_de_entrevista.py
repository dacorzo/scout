"""Mensaje de la empresa en la entrevista (versión 7, 5-dic-2026).

upgrade(): copia de db/migraciones/0006_mensaje_de_entrevista.sql, sin BEGIN; ni COMMIT;. Agrega
`entrevista.mensaje`, `entrevista.preparacion` y `entrevista.estudiante_agendo_en` (opcionales). Sólo agrega.

downgrade(): quita las dos columnas (se pierden los mensajes guardados).

Revision ID: 0006_mensaje_de_entrevista
Revises: 0005_tres_niveles_de_habilidad
Create Date: 2026-12-05
"""
from typing import Sequence, Union

from alembic import op

revision: str = "0006_mensaje_de_entrevista"
down_revision: Union[str, Sequence[str], None] = "0005_tres_niveles_de_habilidad"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.execute("ALTER TABLE entrevista ADD COLUMN IF NOT EXISTS mensaje VARCHAR(1000)")
    op.execute("ALTER TABLE entrevista ADD COLUMN IF NOT EXISTS preparacion VARCHAR(1000)")
    op.execute("ALTER TABLE entrevista ADD COLUMN IF NOT EXISTS estudiante_agendo_en TIMESTAMPTZ")


def downgrade() -> None:
    op.execute("ALTER TABLE entrevista DROP COLUMN IF EXISTS estudiante_agendo_en")
    op.execute("ALTER TABLE entrevista DROP COLUMN IF EXISTS preparacion")
    op.execute("ALTER TABLE entrevista DROP COLUMN IF EXISTS mensaje")
