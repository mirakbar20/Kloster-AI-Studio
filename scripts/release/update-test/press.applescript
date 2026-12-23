-- Works with a window through the accessibility interface of macOS, as a screen reader does.
--   osascript press.applescript press <button>
--   osascript press.applescript text <text>
-- System Events has words of its own, such as "action". A variable with such a name is not read there.
on run {wantedStep, wantedText}
	set seenItems to {}
	set lastProblem to "none"
	repeat 40 times
		set seenItems to {}
		try
			tell application "System Events" to tell (first application process whose bundle identifier is "ai.kloster.studio")
				set allItems to entire contents of window 1
				repeat with itemNumber from 1 to (count of allItems)
					try
						set oneItem to item itemNumber of allItems
						set itemRole to role of oneItem
						if itemRole is "AXButton" then
							set itemNames to {description of oneItem, title of oneItem, name of oneItem}
							set end of seenItems to "button " & my joined(itemNames, "/")
							if wantedStep is "press" and itemNames contains wantedText then
								perform action "AXPress" of oneItem
								return wantedText & " was pressed."
							end if
						else if itemRole is "AXStaticText" then
							set itemText to (value of oneItem) as text
							set end of seenItems to "text " & itemText
							if wantedStep is "text" and itemText contains wantedText then return "The window shows: " & wantedText
						end if
					on error itemProblem
						set lastProblem to itemProblem
					end try
				end repeat
			end tell
		on error windowProblem
			set lastProblem to windowProblem
		end try
		delay 1
	end repeat
	error wantedStep & " " & wantedText & " failed. The window shows: " & my joined(seenItems, ", ") & ". Last problem: " & lastProblem
end run

on joined(parts, separator)
	set oldDelimiters to AppleScript's text item delimiters
	set AppleScript's text item delimiters to separator
	set joinedText to parts as text
	set AppleScript's text item delimiters to oldDelimiters
	return joinedText
end joined
