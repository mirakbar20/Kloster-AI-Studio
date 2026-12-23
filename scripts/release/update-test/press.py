"""Works with a window through the accessibility interface of Linux, as a screen reader does.

press.py press <button>  waits for a button with exactly this name, and presses it
press.py text <text>     waits until the window shows the text
press.py absent <button> fails when there is a button with this name now
"""

import sys
import time

import gi

gi.require_version("Atspi", "2.0")
from gi.repository import Atspi, GLib

ACTION, WANTED = sys.argv[1:3]
BUTTONS = {"push button", "button"}


def nodes(node, depth=0):
    if node is None or depth > 80:
        return
    yield node
    try:
        children = [node.get_child_at_index(i) for i in range(node.get_child_count())]
    except GLib.Error:
        return
    for child in children:
        yield from nodes(child, depth + 1)


def shown(node):
    text = node.get_text_iface()
    return f"{node.get_name() or ''} {Atspi.Text.get_text(text, 0, -1) if text else ''}"


if ACTION == "absent":
    found = any(
        node.get_role_name() in BUTTONS and node.get_name() == WANTED
        for node in nodes(Atspi.get_desktop(0))
    )
    sys.exit(f"{WANTED!r} must not be there." if found else None)

deadline = time.time() + 40
while time.time() < deadline:
    for node in nodes(Atspi.get_desktop(0)):
        try:
            if ACTION == "press":
                if (
                    node.get_role_name() in BUTTONS
                    and node.get_name() == WANTED
                    and node.get_state_set().contains(Atspi.StateType.ENABLED)
                ):
                    node.get_action_iface().do_action(0)
                    print(f"{WANTED} was pressed.")
                    sys.exit()
            elif WANTED in shown(node):
                print(f"The window shows: {WANTED}")
                sys.exit()
        except GLib.Error:
            continue
    time.sleep(1)

sys.exit(f"{ACTION} {WANTED!r} failed.")
