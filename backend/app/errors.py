"""Human-friendly 422 messages.

Pydantic's defaults ("String should have at least 1 character") are written for developers.
This handler keeps FastAPI's 422 response shape ({"detail": [{loc, msg, type, ...}]})
and only rewrites `msg`, keyed by Pydantic's error `type`.
"""

from typing import Any

from fastapi import Request, status
from fastapi.encoders import jsonable_encoder
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse


def friendly_message(error: dict[str, Any]) -> str:
    field = str(error["loc"][-1]) if error["loc"] else "value"
    label = field.replace("_", " ").capitalize()
    ctx = error.get("ctx") or {}

    match error["type"]:
        case "missing":
            return f"{label} is required."
        case "string_too_short":
            # Only used with min_length=1 (after stripping whitespace), i.e. "blank".
            return f"{label} is required."
        case "string_too_long":
            return f"{label} must be at most {ctx['max_length']} characters."
        case "string_type":
            return f"{label} must be text."
        case "greater_than":
            return f"{label} must be greater than {ctx['gt']}."
        case "decimal_parsing" | "decimal_type":
            return f"{label} must be a number."
        case "decimal_max_places":
            return f"{label} can have at most {ctx['decimal_places']} decimal places."
        case "decimal_whole_digits" | "decimal_max_digits":
            return f"{label} is too large."
        case "int_parsing" | "int_type":
            return f"{label} must be a whole number."
        case t if t.startswith("date"):
            return f"{label} must be a valid date (YYYY-MM-DD)."
        case _:
            return error["msg"]  # anything unexpected (e.g. malformed JSON) keeps Pydantic's text


async def validation_exception_handler(_: Request, exc: RequestValidationError) -> JSONResponse:
    errors = [{**error, "msg": friendly_message(error)} for error in exc.errors()]
    return JSONResponse(
        status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
        content={"detail": jsonable_encoder(errors)},
    )
