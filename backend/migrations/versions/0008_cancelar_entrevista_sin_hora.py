"""Cancelar una entrevista que nunca tuvo hora (versión 8, 6-dic-2026).

upgrade(): copia de db/migraciones/0008_cancelar_entrevista_sin_hora.sql, sin BEGIN; ni COMMIT;. `entrevista_check1`
deja de pedir hora a una entrevista «cancelada» (cerrar una vacante o el cierre a los 30 días cancelan las que
seguían «por agendar»). Sólo afloja una regla.

downgrade(): vuelve a la regla anterior (falla si ya hay entrevistas canceladas sin hora).

Revision ID: 0008_cancelar_entrevista_sin_hora
Revises: 0007_cierres_y_espera
Create Date: 2026-12-06
"""
from typing import Sequence, Union

from alembic import op

revision: str = "0008_cancelar_entrevista_sin_hora"
down_revision: Union[str, Sequence[str], None] = "0007_cierres_y_espera"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.execute("ALTER TABLE entrevista DROP CONSTRAINT IF EXISTS entrevista_check1")
    op.execute("ALTER TABLE entrevista ADD CONSTRAINT entrevista_check1 "
               "CHECK (estado IN ('por_agendar', 'cancelada') OR inicia_en IS NOT NULL)")


def downgrade() -> None:
    op.execute("ALTER TABLE entrevista DROP CONSTRAINT IF EXISTS entrevista_check1")
    op.execute("ALTER TABLE entrevista ADD CONSTRAINT entrevista_check1 "
               "CHECK (estado = 'por_agendar' OR inicia_en IS NOT NULL)")
