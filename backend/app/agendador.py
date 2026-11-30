from __future__ import annotations

import logging
import threading
from datetime import datetime

from .controle import iniciaPredicao

logger = logging.getLogger(__name__)

# datetime.weekday(): 0=segunda, ..., 5=sábado, 6=domingo
SABADO = 5


class AgendadorPredicao:
    """Agendador que dispara iniciaPredicao() todo sábado à meia-noite (00:00)."""

    def __init__(self, horario: str = "00:00", dia_semana: int | None = SABADO) -> None:
        self.horario = horario
        self.dia_semana = dia_semana
        self._stop_event = threading.Event()
        self._thread: threading.Thread | None = None
        self._ultima_execucao_data: str | None = None

    def executar_agora(self):
        return iniciaPredicao()

    def _deve_executar(self, agora: datetime) -> bool:
        hoje_str = agora.strftime("%Y-%m-%d")
        hora_str = agora.strftime("%H:%M")
        dia_ok = self.dia_semana is None or agora.weekday() == self.dia_semana
        return dia_ok and hora_str == self.horario and self._ultima_execucao_data != hoje_str

    def _loop(self) -> None:
        while not self._stop_event.is_set():
            agora = datetime.now()
            if self._deve_executar(agora):
                try:
                    iniciaPredicao()
                    self._ultima_execucao_data = agora.strftime("%Y-%m-%d")
                except Exception as exc:
                    logger.error("Erro na execução agendada de iniciaPredicao: %s", exc)
            self._stop_event.wait(30)

    def iniciar(self) -> None:
        if self._thread is None or not self._thread.is_alive():
            self._stop_event.clear()
            self._thread = threading.Thread(target=self._loop, daemon=True)
            self._thread.start()

    def parar(self) -> None:
        self._stop_event.set()


agendador = AgendadorPredicao(horario="00:00", dia_semana=SABADO)
