"""Tres niveles de habilidad (versión 6, 5-dic-2026).

upgrade(): copia de db/migraciones/0005_tres_niveles_de_habilidad.sql, sin BEGIN; ni COMMIT;.
Agrega 'basico' a nivel_habilidad después de 'conoce' (basico = Básico, conoce = Intermedio,
domina = Avanzado). Sólo agrega.

downgrade(): PostgreSQL no quita valores de un enum, así que se rehace el tipo con los dos de
antes; las habilidades en 'basico' pasan a 'conoce'.

Revision ID: 0005_tres_niveles_de_habilidad
Revises: 0004_lo_que_pide_el_backend_completo
Create Date: 2026-12-05
"""
from typing import Sequence, Union

from alembic import op

revision: str = "0005_tres_niveles_de_habilidad"
down_revision: Union[str, Sequence[str], None] = "0004_lo_que_pide_el_backend_completo"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.execute("ALTER TYPE nivel_habilidad ADD VALUE IF NOT EXISTS 'basico' AFTER 'conoce'")


def downgrade() -> None:
    op.execute(r'''
UPDATE estudiante_habilidad SET nivel = 'conoce' WHERE nivel = 'basico';
ALTER TABLE estudiante_habilidad ALTER COLUMN nivel DROP DEFAULT;
ALTER TYPE nivel_habilidad RENAME TO nivel_habilidad_v6;
CREATE TYPE nivel_habilidad AS ENUM ('domina', 'conoce');
ALTER TABLE estudiante_habilidad ALTER COLUMN nivel TYPE nivel_habilidad USING nivel::text::nivel_habilidad;
ALTER TABLE estudiante_habilidad ALTER COLUMN nivel SET DEFAULT 'conoce';
DROP TYPE nivel_habilidad_v6;
''')
