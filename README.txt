PINE DRAMA DOWNLOADER — LOCAL SELF-HOSTED VERSION

Requirements:
- Node.js 18 or newer

Run:
1. Extract this ZIP.
2. Open a terminal in the extracted folder.
3. Run: npm install
4. Run: npm start
5. Open: http://localhost:3000

What works:
- Responsive web UI
- Inspect a pasted URL (reachability/content-type check)
- Create episode slots and select all / individual episodes
- Choose Thai audio and Thai subtitles as labels/preferences
- Download direct video-file URLs that are accessible and authorized

Important:
- A Pine Drama series-page URL is NOT automatically an episode/video URL.
- No Pine Drama API integration is included; do not assume page URLs expose episode lists.
- Thai audio/subtitle choices do not transform a source file. The selected audio/subtitle must already exist in the source or be supplied separately.
- Does not bypass login, DRM, access controls, or provider restrictions.
- For actual automatic episode discovery, integrate an official/authorized provider API in server.js.
