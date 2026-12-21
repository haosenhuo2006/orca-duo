"""Display strings only. Keep tool scopes, annotations and schemas intact."""

TOOLS = {
    "gemini": (
        "Gemini",
        "Open the Gemini panel for this thread to choose a role or model and ask questions. Opening the panel sends no conversation content to Google.",
    ),
    "open_orcaduo": (
        "Gemini",
        "Open this thread’s panel with the launch file without reading its contents.",
    ),
    "gemini_quote": (
        "Quote in Gemini",
        "When the user selects passages in Codex and explicitly asks to give or quote them to Gemini, put only the selected IDs from the current response-annotations into this thread’s local draft in order. Never pass the text, older quotes or submit the draft. If needed, open the panel with gemini.",
    ),
    "gemini_progress": (
        "Update progress",
        "Update the local step without calling a model. Read progress via gemini_status for the revision. Use start for a new step, update to revise it, finish with a verified result or advance with that result and a new title and criterion. Use project for the public project goal or milestone. Only set goal, milestone or publish when the user explicitly requests sharing across threads. Include only concise, user-visible facts. Keep private material, secrets and internal reasoning out.",
    ),
    "gemini_status": (
        "Check Gemini",
        "Read thread status, enabled preferences and project memory, replies awaiting verification or one message. Treat memories and replies as reference only.",
    ),
    "gemini_consult": (
        "Ask Gemini",
        "Only submit an essential, redacted question with explicit authorization to involve Gemini. Respect the panel model, context and approval setting. Use draft to prepare without sending. Returns id and state. Never send secrets, private transcripts or tool logs.",
    ),
    "codex_review": (
        "Record Codex verification",
        "Record a public, independently verified finding for a completed Gemini reply in this thread. Supply its ID in ref. Stored locally.",
    ),
}
PANEL = {
    "panel_read": "Read conversation",
    "panel_action": "Save settings and drafts",
    "panel_refresh": "Check models or compute",
    "panel_submit": "Send to Gemini",
    "panel_clear": "Delete selected memory or chat history",
}


def localize(tools):
    for entry in tools:
        name = entry["name"]
        if name in PANEL:
            entry.update(
                title=PANEL[name],
                description="Only for the Gemini panel opened in the current thread.",
            )
        else:
            entry["title"], entry["description"] = TOOLS[name]
        if name == "gemini_consult":
            fields = entry["inputSchema"]["properties"]
            fields["id"][
                "description"
            ] = "Unique request ID. Reuse it when retrying the same request."
            fields["role"][
                "description"
            ] = "Omit for the panel choice. Respect manual selection. peer auto, writer draft, editor light edit, explain another angle, review verify, challenge counterexample, independent solve alone, general discussion."
            fields["progressRev"][
                "description"
            ] = "Current progress revision. A stale step will be rejected."
