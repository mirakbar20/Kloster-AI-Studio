"""One shape for every refusal: a stable name for the app and a sentence for a person."""

from fastapi.responses import JSONResponse


class Refusal(Exception):
    def __init__(self, status: int, name: str, message: str) -> None:
        super().__init__(message)
        self.status = status
        self.name = name
        self.message = message

    def body(self) -> dict[str, object]:
        return {"error": {"code": self.status, "name": self.name, "message": self.message}}

    def response(self) -> JSONResponse:
        return JSONResponse(self.body(), status_code=self.status)
