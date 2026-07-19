# Tool-Using AI Agent

A small, readable AI agent built on the [Anthropic SDK](https://github.com/anthropics/anthropic-sdk-python).
It runs an agentic loop: on each turn the model decides which tools to call, the
SDK's tool runner executes them, feeds the results back, and repeats until the
model produces a final answer. Powered by Claude Opus 4.8.

## What it can do

The agent ships with a few example tools:

| Tool | Type | Description |
| --- | --- | --- |
| `calculator` | custom | Evaluates arithmetic safely (no `eval`) |
| `current_time` | custom | Current date/time in any IANA timezone |
| `read_file` | custom | Reads a text file from the working directory |
| `list_files` | custom | Lists files in a directory |
| `web_search` | server-side | Searches the web for current information |

The file tools are sandboxed to a single root directory (the working directory
by default) so the agent can't read arbitrary files on disk.

## Setup

```bash
pip install -r requirements.txt
export ANTHROPIC_API_KEY=sk-ant-...   # or run `ant auth login`
```

## Usage

Interactive chat:

```bash
python agent.py
```

One-shot question:

```bash
python agent.py "What is 12.5% of 840, and what time is it in Tokyo?"
```

Type `exit` or `quit` (or press Ctrl-D) to leave the interactive loop.

### Restricting file access

By default the file tools can read anywhere under the current working
directory. Point them at a specific folder with:

```bash
AGENT_FILE_ROOT=/path/to/project python agent.py
```

## Adding your own tool

1. Write a function in `tools.py` with type-annotated arguments and a clear
   docstring (the model reads both to decide when and how to call it).
2. Decorate it with `@beta_tool`.
3. Add it to the `CUSTOM_TOOLS` list.

```python
@beta_tool
def word_count(text: str) -> str:
    """Count the words in a piece of text.

    Args:
        text: The text to count words in.
    """
    return str(len(text.split()))
```

That's it — the tool runner picks it up automatically on the next run.

## Project layout

```
agent.py          # entry point + agentic loop
tools.py          # tool definitions
requirements.txt  # dependencies
```

## Notes

- The tool runner (`client.beta.messages.tool_runner`) is a beta helper in the
  Anthropic SDK; it drives the request → execute → loop cycle for you.
- Conversation history is kept in-process, so the interactive session is
  multi-turn — the model remembers earlier messages within a run.
