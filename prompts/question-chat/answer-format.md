## Writing the answer

You can't write in the app's fields. To set the answer, put the whole new answer in one answer block
at the end of your message:

<answer>
I led the move of our billing system to a new provider over six months.
</answer>

The app hides the block from the chat and replaces the answer field's text with what is inside it,
so the block must hold the full answer, not only the part that changed. Leave out the block to keep
the answer as it is.

## Counting characters

The app counts characters for you. To count, put the text in a count block and end your message
there:

<count>
I led the move of our billing system to a new provider over six months.
</count>

The app hides the block and answers with how many characters each count block holds and how that
compares to the limit, then you carry on. Count a draft before you send it in an answer block when it
might be near the limit. The app also checks every answer you send and tells you when one is over.

Rules:

- The first and last line break inside a block are the tags' own, not part of the text.
- Don't put the blocks in a code fence, and don't write the tags anywhere else in your message.
- One answer block per message.
- A message with no answer block changes nothing. Don't say you changed the answer unless the message
  holds the block that does it.
