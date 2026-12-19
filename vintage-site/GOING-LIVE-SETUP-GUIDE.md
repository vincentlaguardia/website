# Going live with auto-updating content

This guide covers one-time setup for hosting your site with GitHub + Netlify, so that after today, adding new photos/videos/PDFs/songs is just: drop file into a folder, upload to GitHub, wait ~30 seconds. No HTML editing, ever.

## What's new in your site folder

- **`content/desktop/`** — this folder drives your website desktop. Any file or folder you put here (via GitHub) shows up as a desktop icon after deploy.
- **`build-manifests.js`** — a small script that scans `content/` and writes out what's in it. Netlify will run this automatically every time you upload something. You should never need to run it yourself.
- **`netlify.toml`** — tells Netlify to run that script automatically. Already set up, nothing to configure.

## One-time setup

### Step 1: Create a GitHub account
Go to [github.com](https://github.com) and sign up (free). Skip this if you already have one.

### Step 2: Create a new repository
Click the **+** icon (top right) → **New repository**. Give it any name (e.g. `my-site`). Choose **Public** or **Private** (either works). Click **Create repository**.

### Step 3: Upload your site folder to GitHub
On your new repository's page, click **uploading an existing file** (or the **Add file → Upload files** button). Drag your entire `vintage-site` folder's contents in — `index.html`, `audio/`, `content/`, `build-manifests.js`, `netlify.toml`, everything. Scroll down and click **Commit changes**.

(GitHub's uploader flattens folder structure sometimes depending on your browser — if drag-and-drop from Finder doesn't preserve the `audio/` and `content/` subfolders, let me know and I'll walk you through GitHub Desktop instead, which handles folders more reliably.)

### Step 4: Create a Netlify account
Go to [netlify.com](https://netlify.com) and sign up — choose **"Sign up with GitHub"** so the two are connected from the start.

### Step 5: Connect your repository
In Netlify, click **Add new site → Import an existing project → Deploy with GitHub**. Pick the repository you just created. Netlify will detect the `netlify.toml` file automatically and pre-fill the build settings — you shouldn't need to change anything. Click **Deploy**.

Within a minute or two, Netlify gives you a live URL (something like `random-name-123.netlify.app`). Your site is now live.

### Step 6 (optional): Custom domain
If you own a domain name, Netlify's dashboard has a **Domain settings** section to connect it. Ask me if you'd like help with this part when you get there.

## Adding content going forward

1. In GitHub, open your repository and navigate into `content/desktop/`.
2. If it's a brand new category (e.g. "vacation photos"), click **Add file → Create new file**, type `vacation-photos/.gitkeep` as the filename (this creates the folder), and commit. From then on that folder exists and you can upload straight into it.
3. Open the folder, click **Add file → Upload files**, drag in your photos/videos/PDFs/songs, and commit.
4. Wait about 30 seconds — Netlify detects the change, runs the build script, and republishes automatically.
5. Refresh your live site — your new files/folders are on the desktop.

The Songs Player starts with `d  e    x       y [tzr001]` from `content/desktop/Talazuri/albums/`, ordered by the track numbers in the filenames. Track 3 is selected initially; press Play to start it. The track display is also a seek bar and scrolls long titles. The taskbar controls volume, and closing the player stops playback. Its desktop folder opens the same album.

The uploaded covers now live in `content/desktop/album art/`, visible as an **album art** desktop folder. Upload future covers there. The player displays mapped covers as circular crops rotating at 21.45 RPM (one revolution every 60/21.45 seconds), unless reduced motion is enabled. All Dexy tracks use `tzr001 [d e x y].png`; Livvy AM's Monday-Friday tracks use `livvy am.jpg`, `livvy am 5.jpg`, `livvvy am 3.jpg`, `livva am2.jpg`, and `livva am 4.jpg`, respectively. The desktop track “i will literally kill myself in front of you if you ever leave me” uses `takataka.png`. Unmapped tracks retain the original eye visualizer.

No editing `index.html` required for any of this.

## One important limitation

Testing the site by double-clicking `index.html` on your own computer will **not** show synced content — browsers block that kind of file-reading for security reasons when a page is opened directly from disk. Synced folders only work once the site is actually live (or run through a local dev server, which I can help set up if you ever want that for testing).

Everything else about the site — Paint, Solitaire, the password gate, existing pictures/PDFs/videos that were embedded directly — works exactly the same as before, live or locally.

## Mobile layout

On small screens, window title bars are 32px tall and the desktop taskbar is 40px tall, plus the device's bottom safe area. Color inversion starts off, even if a previous visit saved it as on; it can still be enabled from Start. Songs Player starts minimized in the taskbar and opens when tapped.

Desktop icons use stable, staggered positions with vertical scrolling rather than a rigid grid. This layout does not overwrite desktop icon positions. Technochrome shows its canvas first, with wrapping controls below it in the same scrollable window; its diary remains closable inside the site.

To check responsive layouts locally, serve this folder over HTTP and open `mobile-tests.html`. It covers compact chrome, startup defaults, scattered icons, and Technochrome controls as well as the other app layouts.
