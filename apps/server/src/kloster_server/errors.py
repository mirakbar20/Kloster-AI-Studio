"""One shape for every refusal: a stable name for the app and a sentence for a person."""


class Refusal(Exception):
    def __init__(self, status: int, name: str, message: str) -> None:
        super().__init__(message)
        self.status = status
        self.name = name
        self.message = message

    def body(self) -> dict[str, object]:
        return {"error": {"code": self.status, "name": self.name, "message": self.message}}
