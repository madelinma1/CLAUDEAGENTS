"""Custom tools for the agent.

Each tool is defined as a plain Python function decorated with ``@beta_tool``.
The decorator turns the function signature and docstring into a JSON schema
that Claude uses to decide when and how to call the tool. The tool runner in
``agent.py`` executes these functions automatically when Claude requests them.

To add a new tool: write a function with type-annotated arguments and a clear
docstring, decorate it with ``@beta_tool``, and add it to ``CUSTOM_TOOLS``.
"""

from __future__ import annotations

import ast
import datetime as _dt
import operator
import os
from pathlib import Path
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from anthropic import beta_tool

# The directory the file tools are allowed to read from. Defaults to the
# current working directory; every path is resolved and checked against this
# root so the agent can't read arbitrary files elsewhere on disk.
_FILE_ROOT = Path(os.environ.get("AGENT_FILE_ROOT", ".")).resolve()

# Operators permitted inside the calculator. Anything outside this set is
# rejected, so the tool can evaluate arithmetic without exposing ``eval``.
_ALLOWED_BINOPS = {
    ast.Add: operator.add,
    ast.Sub: operator.sub,
    ast.Mult: operator.mul,
    ast.Div: operator.truediv,
    ast.FloorDiv: operator.floordiv,
    ast.Mod: operator.mod,
    ast.Pow: operator.pow,
}
_ALLOWED_UNARYOPS = {
    ast.UAdd: operator.pos,
    ast.USub: operator.neg,
}


def _eval_node(node: ast.AST) -> float:
    """Recursively evaluate a parsed arithmetic expression node."""
    if isinstance(node, ast.Constant):
        if isinstance(node.value, (int, float)) and not isinstance(node.value, bool):
            return node.value
        raise ValueError(f"Unsupported constant: {node.value!r}")
    if isinstance(node, ast.BinOp) and type(node.op) in _ALLOWED_BINOPS:
        return _ALLOWED_BINOPS[type(node.op)](_eval_node(node.left), _eval_node(node.right))
    if isinstance(node, ast.UnaryOp) and type(node.op) in _ALLOWED_UNARYOPS:
        return _ALLOWED_UNARYOPS[type(node.op)](_eval_node(node.operand))
    raise ValueError("Only arithmetic expressions are allowed.")


@beta_tool
def calculator(expression: str) -> str:
    """Evaluate a basic arithmetic expression and return the result.

    Supports + - * / // % ** and parentheses on numbers only. Use this for
    any exact arithmetic instead of computing it yourself.

    Args:
        expression: The arithmetic expression, e.g. "2 * (3 + 4) ** 2".
    """
    try:
        tree = ast.parse(expression, mode="eval")
        result = _eval_node(tree.body)
    except ZeroDivisionError:
        return "Error: division by zero."
    except (ValueError, SyntaxError) as exc:
        return f"Error: {exc}"
    return str(result)


@beta_tool
def current_time(timezone: str = "UTC") -> str:
    """Get the current date and time in a given IANA timezone.

    Args:
        timezone: An IANA timezone name, e.g. "UTC", "America/New_York",
            "Europe/London". Defaults to "UTC".
    """
    try:
        tz = ZoneInfo(timezone)
    except (ZoneInfoNotFoundError, ValueError):
        return f"Error: unknown timezone {timezone!r}."
    now = _dt.datetime.now(tz)
    return now.strftime("%Y-%m-%d %H:%M:%S %Z")


@beta_tool
def read_file(path: str, max_bytes: int = 20000) -> str:
    """Read a UTF-8 text file from the agent's working directory.

    Only files inside the configured root directory can be read.

    Args:
        path: Path to the file, relative to the agent's working directory.
        max_bytes: Maximum number of bytes to read (default 20000). Content
            beyond this limit is truncated.
    """
    try:
        target = (_FILE_ROOT / path).resolve()
    except (OSError, ValueError) as exc:
        return f"Error: invalid path: {exc}"

    if target != _FILE_ROOT and _FILE_ROOT not in target.parents:
        return "Error: path is outside the allowed directory."
    if not target.is_file():
        return f"Error: no such file: {path}"

    try:
        data = target.read_bytes()[: max(0, max_bytes)]
        text = data.decode("utf-8", errors="replace")
    except OSError as exc:
        return f"Error: could not read file: {exc}"

    if len(data) >= max_bytes:
        text += "\n... [truncated]"
    return text


@beta_tool
def list_files(directory: str = ".") -> str:
    """List the files and subdirectories in a directory.

    Only directories inside the configured root can be listed.

    Args:
        directory: Path to the directory, relative to the agent's working
            directory. Defaults to the working directory itself.
    """
    try:
        target = (_FILE_ROOT / directory).resolve()
    except (OSError, ValueError) as exc:
        return f"Error: invalid path: {exc}"

    if target != _FILE_ROOT and _FILE_ROOT not in target.parents:
        return "Error: path is outside the allowed directory."
    if not target.is_dir():
        return f"Error: no such directory: {directory}"

    entries = []
    for item in sorted(target.iterdir()):
        entries.append(f"{item.name}/" if item.is_dir() else item.name)
    return "\n".join(entries) if entries else "(empty directory)"


# The list of custom tools the agent exposes. Server-side tools (e.g. web
# search) are added separately in agent.py because they have no local function.
CUSTOM_TOOLS = [calculator, current_time, read_file, list_files]
