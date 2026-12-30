# Paper Elf
Drop a PDF or photo of a letter or bill into a Box folder. Paper Elf explains it, lists deadlines, flags warning signs and drafts a reply.

## Setup (inside your Sprite)
1. In the Fly.io dashboard, add a **Box** connector and allow your Sprite to use it.
2. Run `sprite-env connectors find box` and copy the gateway URL.
3. Create a Box folder. Its ID is the number at the end of its web address.
4. Get a Gemini API key from Google AI Studio, or add a Gemini connector.

```
npm install
export BOX_GATEWAY="http://sprite.internal/v1/gateway/box/<connection_id>"
export BOX_FOLDER_ID="123456789"
export GEMINI_API_KEY="..."        # or GEMINI_GATEWAY="<gemini connector URL>"
export APP_KEY="a-long-random-phrase"
npm start
```
Open the Sprite's URL for port 8080, enter APP_KEY and press **Examine** on a file.
The page lists your Box files. Nothing is analysed until you press Examine.

## Decisions
- TypeScript, no web framework.
- A JSON file instead of SQLite: one user, very little data.
- You choose which file is examined, so nothing is sent without asking.
- Use made-up documents in demos. Files are sent to Google's model for analysis.

## Investigator
Also needs `TAVILY_GATEWAY` (web search) and `DEEPGRAM_GATEWAY` (voice).

- The hook is now "investigate before you pay", not just summarise.
- Only the sender, document type, contacts and a short summary go into the evidence step; searches use sender, type and contacts.
- A clue without a real search result behind it is marked "unconfirmed".
- Scam memory compares contacts with earlier letters that had warnings.

## Any document
- The elf detects the type, then runs a default checklist or one you paste in.
- A "pass" needs a quoted line, otherwise it shows "Can't tell".
- Web investigation runs only for money documents or ones with warning signs.

## The story
The elf reads your "wish list" and routes it: Nice List, Santa's workshop (improved draft),
or Krampus (on-screen shred and safety steps). Rules in `src/route.ts` decide, and Box files are never changed.
- Upload from the page saves to Box and examines in one step. Settings can live in `.env` (never committed).
