-- Works with a window through the accessibility interface of macOS, as a screen reader does.
--   osascript press.applescript press <button>
--   osascript press.applescript text <text>
on run {action, wanted}
	tell application "System Events" to tell process "kloster-ai-studio"
		repeat 40 times
			try
				repeat with item_ in (entire contents of window 1)
					try
						set role_ to role of item_
						if action is "press" and role_ is "AXButton" then
							if (description of item_ is wanted) or (title of item_ is wanted) or (name of item_ is wanted) then
								perform action "AXPress" of item_
								return wanted & " was pressed."
							end if
						else if action is "text" and role_ is "AXStaticText" then
							if (value of item_ as text) contains wanted then return "The window shows: " & wanted
						end if
					end try
				end repeat
			end try
			delay 1
		end repeat
	end tell
	error action & " " & wanted & " failed."
end run
