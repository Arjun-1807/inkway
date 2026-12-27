class ExportError(Exception):
    """An upload we can't use. `message` is shown to the person who uploaded it."""

    def __init__(self, code: str, message: str, status: int = 422) -> None:
        super().__init__(message)
        self.code = code
        self.message = message
        self.status = status
