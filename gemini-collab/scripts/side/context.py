"""Lightweight local estimates. No token-counting requests and no summary model."""

import re


def estimate(text):
    # Mixed Chinese / English code. This is a UI approximation, never a billing figure.
    if not text:
        return 0
    ascii_count = len(text.encode("ascii", "ignore"))
    marks = len(re.findall(r"[^a-zA-Z0-9\s]", text, flags=re.ASCII)) - (
        len(text) - ascii_count
    )
    return max(
        1,
        round(
            0.273 * ascii_count
            + 1.09 * (len(text) - ascii_count)
            + 0.29 * max(0, marks)
        ),
    )


def shorten(text, cap, english=False):
    total = estimate(text)
    if total <= cap:
        return text
    marker = "\n[excerpt]\n" if english else "\n[中间已节选]\n"
    n = max(1, int(len(text) * (cap - estimate(marker)) / total))

    def take(k):
        a = int(k * 0.6)
        return text[:a] + marker + text[-max(1, k - a) :]

    while n > 8 and estimate(take(n)) > cap:
        n = int(n * 0.9)
    return take(n)


def history_block(rows, compact, english=False):
    """Newest first. Never truncate the current user question or selected files."""

    def format_record(parts):
        separator = " · " if english else "： "
        return "\n".join(label + separator + value for label, value in parts if value)

    old = [[(label, text) for label, text in record if text] for record in rows]
    before = "\n\n".join(format_record(r) for r in reversed(old))
    if not compact or not old or estimate(before) <= 2350:
        return before, 0
    result = []
    left = 2300
    for i, record in enumerate(old):
        # More space for recent evidence. Redistribute slack from short fields.
        n = len(old) - i
        budget = int(
            left * (1 if n == 1 else 0.59 if n == 2 else 0.43 if n == 3 else 0.36)
        )
        total = sum(estimate(v) for _, v in record)
        if total <= budget:
            clipped = record
        else:
            limits = [
                int(budget * f)
                for f in ([0.22, 0.5, 0.28] if len(record) == 3 else [0.32, 0.68])
            ]
            costs = [estimate(t) for _, t in record]
            slack = sum(max(0, a - b) for a, b in zip(limits, costs))
            for j in sorted(
                range(len(record)), key=lambda k: costs[k] - limits[k], reverse=True
            ):
                extra = min(slack, max(0, costs[j] - limits[j]))
                limits[j] += extra
                slack -= extra
            clipped = [
                (label, shorten(v, limits[j], english))
                for j, (label, v) in enumerate(record)
            ]
        block = format_record(clipped)
        left -= estimate(block) + 2
        result.insert(0, block)
    after = "\n\n".join(result)
    return after, max(0, estimate(before) - estimate(after))
