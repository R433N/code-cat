# CodeCat

Practise typing Python, Java and C++ snippets or paste your own code. Custom
code stays in the browser.

## Run locally

1. Install Node.js 22 or newer and run `npm ci`.
2. Start MongoDB and create a `.env` file in the project root with
   `MONGO_URI=mongodb://127.0.0.1:27017/codecat`.
   If you already have a database, keep your existing `MONGO_URI`.
3. Run `npm run snippets:check`, then `npm run seed` to add the library to MongoDB.
4. Run `npm start` and open http://localhost:7070.

## Deploy to Render

`render.yaml` describes a free web service that redeploys on every push to `main`.

1. Create a hosted MongoDB database, such as MongoDB Atlas, and allow connections
   from Render.
2. Fill that database from your computer. Put its address in `.env` as `MONGO_URI`,
   then run `npm run seed`.
3. In the Render Dashboard, choose **New > Blueprint**, select this repository and
   enter `MONGO_URI` when asked. Never commit the address.

Free services sleep after 15 minutes without traffic and take about a minute to wake.

## Visitor analytics

Set `UMAMI_WEBSITE_ID` to count visits and practice rounds with
[Umami](https://umami.is). Without it, no analytics script is loaded. Events record
the language, difficulty, speed and accuracy, never the code or keystrokes.

## Add practice snippets in bulk

Add files to `seeds/data/<language>/<difficulty>/`. Use `python`, `java` or `cpp`
and `beginner`, `intermediate` or `advanced`. No changes to the app are needed.

- One example per `.py`, `.java` or `.cpp` file, matching the language folder.
- Or many per `.txt` pack, separated by a line containing only `===`.
  The original `<language>/<difficulty>.txt` files still work.

For example, `seeds/data/python/beginner/strings.txt` could contain:

```text
print("hello".upper())
===
name = "Ada"
print(name[::-1])
```

`npm run snippets:check` validates the files and counts unique snippets **without
connecting to MongoDB**. It checks the format, not syntax. Use reviewed code
you have permission to share. Keep examples within 5,000 characters and use
printable ASCII and newlines after whitespace cleanup. Snippets are never executed.

`npm run seed` imports into the database specified by `MONGO_URI`. It inserts
only new combinations of language, difficulty and cleaned code, in batches of
500. Re-running it preserves existing IDs and unrelated records. Editing a snippet
adds a new version; removing a file does not delete anything from the database.
The first run creates a unique index. If the database already contains exact
duplicates, resolve those before retrying the import.

To check and import just one pack from outside the repository, pass a folder
containing the same language/difficulty structure (a subset is fine):

```sh
npm run snippets:check -- ./my-pack
npm run seed -- ./my-pack
```

## Practice controls

- **Esc** in the game or results retries the same code and resets the timer.
  **Next snippet** works through a shuffled set for each language and difficulty.
  Switching categories preserves your place. Reloading the page starts fresh.
  New imports join the next shuffle. Only IDs and the current snippet are sent
  to the browser, and no user account or server-side history is needed.
- **Tab** and **Shift+Tab** navigate the controls.
- In **Paste**, use **Ctrl/⌘ + ]** to indent and **Ctrl/⌘ + Enter** to start.
  **Simplify punctuation** changes smart quotes, dashes and ellipses in the
  editor so you can review the changes before typing.
- The first typed character starts the timer. Enter advances a line and skips
  indentation automatically. Backspace lets you fix a typo, but the original
  mistake still counts toward accuracy.

## Tests

`npm test` runs the cleaner, importer and API tests. `npm run test:browser` exercises the
page in an installed Google Chrome. For a nonstandard Chrome or Chromium install,
set `CHROME_PATH` to the browser executable. Neither suite needs a running app
or a database.
