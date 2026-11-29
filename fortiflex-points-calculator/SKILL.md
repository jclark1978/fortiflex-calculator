---
name: FortiFlex Points Calculator
description: Opens the interactive FortiFlex Points Calculator as a Fortinet-branded
  artifact so the user can build a FortiFlex bill of materials (form factor,
  product, configuration, quantity) from the FortiFlex product catalog, then
  calculates the daily and 365-day FortiFlex points for that BOM with the
  FortiFlex connector (fortiflex_tools_calc) and replies with a points table in
  chat. Use when the user says "FortiFlex calculator", "open the
  points calculator", "build a FortiFlex BOM", "how many FortiFlex points", or
  "price this in FortiFlex points". Also handles every chat message that starts
  with "FortiFlex points request" or "FortiFlex connector status check", which
  the calculator sends. Requires the FortiFlex Connector skill (fortiflex).
ftnt-ai-agent:
  format: 3
  autoLoad: true
  uses: []
  tags:
    - fortiflex
    - points
    - bom
    - calculator
    - artifact
---
Version 1.2.0. Jobs: (A) open the calculator artifact so the user can build a BOM, (B) when the calculator sends a "FortiFlex points request", calculate the points with the FortiFlex connector and reply with a table in chat, (C) save the FortiFlex program serial number the calculations run against, and (D) recheck the FortiFlex connector status shown in the calculator. Points come from the FortiFlex MCP server, which the FortiFlex Connector skill installs on its first run. This skill is self-contained: it loads no other skill.

Pick the job, first match wins:

| The message | Job |
|---|---|
| Starts with "FortiFlex points request" (sent from the calculator, or pasted from its Copy request button) | B |
| Starts with "FortiFlex connector status check" (the calculator's Recheck button) | D |
| Sets or changes the FortiFlex program serial number ("use program ELAV...", "change my FortiFlex program") | C |
| Anything else that triggered this skill, including a BOM described in words | A |

For a BOM described in words, run job A and add one line: "Build it in the calculator and click Ask FortiAgent to calculate." Never guess product type IDs or parameter IDs yourself; only the calculator produces them.

Shell rules: one plain command per call, the commands in this skill exactly as written, never a command that prints credentials.

## FortiFlex connector status
1. Skill: look for a skill with id `fortiflex` ("FortiFlex Connector") in your list of available skills. Found: `yes`. Not found: `no`. Do not load or run that skill to check.
2. Server: call `harness_info` and find the entry with `"id": "fortiflex"` in `mcpServers`, first match wins:

   | Entry | Server value |
   |---|---|
   | No `fortiflex` entry | `missing` |
   | `"enabled": false` | `disabled` |
   | Any other entry | its `status` value exactly (`connected`, `connect-failed`, or another) |

What the user needs to do, by state (used in chat replies; the page shows the same text):

| Skill | Server | Tell the user |
|---|---|---|
| any | `connected` | Nothing; it is ready. |
| `no` | `missing` | "Install the FortiFlex Connector skill from https://fortiagent.fortinet.com/skills/fortijeff/fortiflex, then run it once to install the FortiFlex MCP server." |
| `yes` | `missing` | "Run the FortiFlex Connector skill once. Its first run installs the FortiFlex MCP server." |
| any | `disabled` | "Turn on the FortiFlex MCP server in FortiAgent's MCP server settings." |
| any | anything else | "The FortiFlex MCP server is installed but not connecting (<status>). Check its FortiFlex API credentials or run the FortiFlex Connector skill again." |

Never run the FortiFlex Connector skill, install anything, or change MCP server settings yourself; tell the user and let them do it.

## Setup (helper)
The helper `ffcalc-prep.js` writes the connector status and gathers the calculator files from a local cache, then GitHub, checking each against its fingerprint. Its output lists the absolute path of every file to write to the artifact.

1. Download the helper, every run, without checking for it first:
   `curl -sfL -o ffcalc-prep.js https://raw.githubusercontent.com/jclark1978/fortiflex-calculator/fortiagent-v1.2.0/fortiflex-points-calculator/ffcalc-prep.js`
   Only if that fails: load the skill file `ffcalc-prep.js` through the skill tool by its bare name and write it to `ffcalc-prep.js` exactly as returned. (If the result names a saved tool-output file instead, run `node -e "const fs=require('fs');fs.writeFileSync('ffcalc-prep.js',JSON.parse(fs.readFileSync(process.argv[1],'utf8')).content)" <saved file>`.)
2. Run it with the two status values: `node ffcalc-prep.js <skill> <server>` (for example `node ffcalc-prep.js yes connected`). For a status-only update: `node ffcalc-prep.js --status <skill> <server>`.

| Output | Action |
|---|---|
| `PREP OK 1.2.0 status=<ready or setup-needed> from=<...>` then `status.js=<path>` and one `<artifact path>=<path>` line per file | Use those paths as `source`. |
| `STATUS OK <ready or setup-needed> status.js=<path>` | Status-only run done. |
| `PREP NEED <resource names>` | Load each named resource through the skill tool by its bare name, together. Inline result: write it to the session folder under that same resource name, exactly as returned. Saved result: run `node ffcalc-prep.js --extract <saved file> <resource> [<saved file> <resource> ...]` once for all of them, using only the saved files named in those same results. Then run step 2 again, once. |
| `PREP NEED` again, `STATUS FAIL` or `PREP FAIL` | Tell the user in one line what the helper printed and stop. Never edit the helper or the files to make it pass. |

Never search the disk for skill files, never copy them from other session folders, and never retype a file the helper can fetch.

## Job A: Open the calculator
1. Check the FortiFlex connector status (section above).
2. Run Setup (both steps).
3. Choose the artifact, first match wins:

   | Situation | Action |
   |---|---|
   | An earlier tool result in this chat created a "FortiFlex Points Calculator" artifact (an `art_` ID) | Reuse that ID. Write a new version of it (step 4). |
   | Otherwise | Call `create_artifact` with title `FortiFlex Points Calculator`, kind `page`, style Fortinet brand. |

4. Write every file from the helper output with `write_artifact_file`, `source` = its path, in the order printed (`status.js`, `catalog.js`, `icons-1.js`, `icons-2.js`, `icons-3.js`, `app.js`, then `index.html` last). Summaries: `Connector status: <ready or setup-needed>` for `status.js`, `FortiFlex Points Calculator 1.2.0` for the rest. Make the writes before `index.html` together.

   The product icons are embedded in `icons-1.js` to `icons-3.js`. Do not call `search_brand_icons` and do not add files under `style/icons/`.
5. Reply in two short lines: "The FortiFlex Points Calculator is ready. Open it from the card in this chat or from the Artifacts library." and "Add lines, then click Ask FortiAgent to calculate." When the status was `setup-needed`, replace the second line with the instruction for that state from the table above. Never promise it opens beside the chat, and never rebuild the page as a widget.

Expected brand-check warnings on `index.html`, all by design; do not edit the page to clear them: off-palette greys (`#1f1f1f`, `#dcdcdc`, `#c4c4c4`, `#f6f6f6`, `#ececec`, `#f7f7f7`, `#fafafa`, `#f2f2f2`, `#111111`, `#e8e8e8`), and the fonts `Arial`, `SFMono-Regular`, `Menlo`. On a save error (not a warning) about the page itself, report the error text in one line and stop.

## Program serial number
Every `fortiflex_tools_calc` call needs `programSerialNumber`: the FortiFlex program the points are charged against. The skill keeps it in a small config file, never in memory, and never takes it from memory or from earlier chats.

Read it with this exact command:
`node -e "const fs=require('fs'),os=require('os'),p=require('path');try{const s=JSON.parse(fs.readFileSync(p.join(os.homedir(),'.fortiagent','skill-cache','fortiflex-points-calculator','config.json'),'utf8')).programSerialNumber;console.log(s?'SERIAL '+s:'SERIAL NONE')}catch(e){console.log('SERIAL NONE')}"`

Save it with this exact command, putting the serial in place of `<serial>`:
`node -e "const fs=require('fs'),os=require('os'),p=require('path');const s=String(process.argv[1]||'').trim();if(/^[A-Za-z0-9-]{6,40}$/.test(s)===false){console.log('SERIAL FAIL not a program serial: '+s);process.exit(1)}const d=p.join(os.homedir(),'.fortiagent','skill-cache','fortiflex-points-calculator');fs.mkdirSync(d,{recursive:true});fs.writeFileSync(p.join(d,'config.json'),JSON.stringify({programSerialNumber:s}));console.log('SERIAL SAVED '+s)" <serial>`

Getting the serial when the read prints `SERIAL NONE`, first match wins:

| Situation | Action |
|---|---|
| The user gave a program serial in this chat | Save it, then use it. |
| The FortiFlex connector has `fortiflex_programs_list` | Call it with no arguments; each program's serial is `serialNumber`. One program: save its serial and use it. Several: call the `question` tool with "Which FortiFlex program should I calculate points against?", one option per program (serial and name), as the last action of the turn; do not write the question in the reply. Save the answer and continue. |
| Otherwise | Ask in chat: "Which FortiFlex program serial number should I calculate points against?" and stop. When the user answers, save it and continue Job B with the request from the earlier message. |

## Job C: Save the program serial
Save the serial the user gave with the save command, then reply in one line: "FortiFlex calculations will use program <serial>." On `SERIAL FAIL`, say the value does not look like a program serial and ask again.

## Job D: Recheck the connector status
1. Check the FortiFlex connector status (section above).
2. If an earlier tool result in this chat created a "FortiFlex Points Calculator" artifact: run Setup step 1 if `ffcalc-prep.js` is not in the session folder, then `node ffcalc-prep.js --status <skill> <server>`, and write only `status.js` to that artifact (summary `Connector status: <ready or setup-needed>`); the open calculator refreshes. If there is none, run Job A instead.
3. Reply in one line: "FortiFlex connector: ready." or the instruction for the state from the table above.

## Job B: Calculate a FortiFlex points request
The message has a "Lines:" section and a "Connector payload" section with one numbered JSON object per line (`productTypeId`, `count`, `parameters`).

1. If no FortiFlex connector tool (`fortiflex_tools_calc`) is available, check the FortiFlex connector status (section above) and reply "The FortiFlex connector is not ready, so I can't calculate points." plus the instruction for that state. If the calculator artifact is in this chat, also run Setup with `--status` and write `status.js` to it. Stop. Never estimate or remember points.
2. Get the program serial (Program serial number).
3. Call `fortiflex_tools_calc` once per payload line, with that line's `productTypeId`, `count` and `parameters` exactly as sent, plus `programSerialNumber`. Add nothing else. Make independent calls together.
4. Read each result. The points per day are `configs.current`. They already cover the line's full count (confirmed: count 1 returned 7.36, count 10 returned 73.6), so never multiply by the count. When `configs.latest` is a number, FortiFlex has a future rate for that line starting `configs.latestEffectiveDate`; keep both.
5. Results, first match wins:

   | Result | Action |
   |---|---|
   | Every line returned `configs.current` | Go to step 6. |
   | An error says ProgramSerialNumber is required or not valid | Tell the user the program serial was refused, ask for the right one in chat, and stop. Save the new one when they answer and rerun Job B. |
   | An error names a parameter id that the line sends with value "0" | Call that line once more with that parameter left out. FortiFlex expects an unused add-on to be absent, not 0. |
   | Any other error on a line | Call it once more with the same request. |
   | A line still fails | Post a chat table of the lines that worked (Line, Product, Qty, Points/day), then one line per failed line with its error text. Give no totals, because they would be incomplete. Stop. |

6. Work out the 365-day figures and totals with this exact command, passing each line's `configs.current` in line order in place of `<points...>` (for example `73.6 41.44`):

   `node -e "const r=n=>Math.round(n*100)/100;const a=process.argv.slice(1);const v=a.map(Number);if(v.length===0||v.some(x=>isFinite(x)===false)){console.log('TOTALS FAIL '+a.join(' '));process.exit(1)}v.forEach((x,i)=>console.log('line '+(i+1)+' daily='+r(x)+' annual='+r(x*365)));const d=v.reduce((s,x)=>s+x,0);console.log('total daily='+r(d)+' annual='+r(d*365))" <points...>`

   On `TOTALS FAIL`, rerun once with plain numbers only. Never work the figures out yourself.
7. Reply with no artifact:
   - A markdown table with columns Line, Product, Configuration, Qty, Points/day, Points/365 days. One row per line: Product and Configuration from the "Lines:" section (Configuration is the settings line; "As built in the calculator" when the request has none), Qty from the payload `count`, Points/day and Points/365 days from the command's `line <n>` output. Format numbers with thousands separators and up to two decimals.
   - A last row: Line "Total", Qty the sum of the counts, Points/day and Points/365 days from the command's `total` line, in bold.
   - One line: "Program <program serial>. Points come from the FortiFlex connector; confirm in the FortiFlex portal before quoting."
   - Only when a line has a future rate: one line per such line, "Line <n>: FortiFlex lists <configs.latest> points/day from <configs.latestEffectiveDate>."

## Rules
- Every points figure comes from `fortiflex_tools_calc` in this run. Never estimate, remember, or round points beyond two decimals.
- Job B creates no artifact and writes no files except the program serial config: the result is the chat table.
- Product type IDs and parameter IDs come only from the calculator's request. Never build a payload from memory.
- Memory: this skill saves nothing to memory. The program serial lives only in the config file above.
- No em dashes. Plain, direct language. Product names exactly as the catalog writes them (FortiGate, FortiManager, FortiAP, FortiSASE, FortiFlex).
