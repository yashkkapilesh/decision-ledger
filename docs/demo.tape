# Record a terminal demo GIF with vhs (https://github.com/charmbracelet/vhs):
#   vhs docs/demo.tape
Output docs/demo.gif
Set FontSize 16
Set Width 1300
Set Height 800
Set TypingSpeed 40ms

Type "npx decision-ledger demo"
Enter
Sleep 4s
Type "npx decision-ledger detect examples/slack-export --redact"
Enter
Sleep 4s
Type "npx decision-ledger search 'address autocomplete' --dir examples/decisions"
Enter
Sleep 3s
