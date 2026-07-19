"""A tool-using AI agent built on the Anthropic SDK.

The agent runs an interactive loop in the terminal. On each turn it hands the
conversation to Claude along with a set of tools; Claude decides which tools to
call, the SDK's tool runner executes them, feeds the results back, and repeats
until Claude produces a final answer.

Usage:
    export ANTHROPIC_API_KEY=sk-ant-...      # or run `ant auth login`
    python agent.py                           # interactive chat
    python agent.py "What is 12.5% of 840?"  # one-shot question

Type 'exit' or 'quit' (or press Ctrl-C / Ctrl-D) to leave the interactive loop.
"""

from __future__ import annotations

import sys

import anthropic

from tools import CUSTOM_TOOLS

MODEL = "claude-opus-4-8"
MAX_TOKENS = 8000

SYSTEM_PROMPT = (
    "You are a helpful assistant with access to tools. "
    "Use the calculator for any exact arithmetic rather than computing it "
    "yourself. Use the web_search tool when a question depends on current "
    "information or facts you're unsure about. Use the file tools to inspect "
    "files in the working directory when the user asks about them. "
    "Keep answers concise and lead with the result."
)

# Server-side tools run on Anthropic's infrastructure — there's no local
# function to implement, so they're passed as plain dicts alongside the custom
# tools. Web search lets the agent answer questions about current events.
SERVER_TOOLS: list[dict] = [
    {"type": "web_search_20260209", "name": "web_search", "max_uses": 5},
]

TOOLS = CUSTOM_TOOLS + SERVER_TOOLS


def run_turn(client: anthropic.Anthropic, messages: list[dict]) -> str:
    """Run one agentic turn to completion and return Claude's final text.

    ``messages`` is mutated in place so the caller retains full conversation
    history for the next turn.
    """
    runner = client.beta.messages.tool_runner(
        model=MODEL,
        max_tokens=MAX_TOKENS,
        system=SYSTEM_PROMPT,
        tools=TOOLS,
        messages=messages,
    )

    final = None
    for message in runner:
        final = message
        # Mirror the assistant turn into our own history so the next user
        # turn continues the same conversation.
        messages.append({"role": "assistant", "content": message.content})
        tool_response = runner.generate_tool_call_response()
        if tool_response is not None:
            messages.append(tool_response)

    if final is None:
        return "(no response)"
    return "".join(block.text for block in final.content if block.type == "text")


def main() -> int:
    try:
        client = anthropic.Anthropic()
    except Exception as exc:  # noqa: BLE001 - surface any setup error clearly
        print(f"Failed to initialise Anthropic client: {exc}", file=sys.stderr)
        print(
            "Set ANTHROPIC_API_KEY or run `ant auth login` first.",
            file=sys.stderr,
        )
        return 1

    messages: list[dict] = []

    # One-shot mode: everything after the script name is treated as a question.
    if len(sys.argv) > 1:
        question = " ".join(sys.argv[1:])
        messages.append({"role": "user", "content": question})
        print(run_turn(client, messages))
        return 0

    # Interactive mode.
    print("Tool-using agent. Type 'exit' to quit.\n")
    while True:
        try:
            user_input = input("you > ").strip()
        except (EOFError, KeyboardInterrupt):
            print()
            break

        if not user_input:
            continue
        if user_input.lower() in {"exit", "quit"}:
            break

        messages.append({"role": "user", "content": user_input})
        try:
            answer = run_turn(client, messages)
        except anthropic.APIError as exc:
            print(f"[API error: {exc}]\n", file=sys.stderr)
            continue
        print(f"\nagent > {answer}\n")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
