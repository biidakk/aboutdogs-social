# AboutDogs automatic posting: how it works and one-time setup

## How it runs

1. **Every Tuesday, 09:00 UK:** a Claude task writes next week's 7 posts (Monday to Sunday) from the app data and the aboutdogs.co.uk guides. It opens a pull request labelled `social-batch`, and GitHub emails you.
2. **A few minutes later:** GitHub checks the posts, draws the pictures and adds a comment to the pull request with every picture and caption.
3. **You approve:**
   - **For now:** approve a week by merging its pull request (green "Squash and merge" button).
   - **Later, once you're happy:** set the repository variable `AUTO_MERGE` to `true`. Batches are then approved automatically after 24 hours unless you close them or add the label `hold`.
4. **Every day, 19:00 UK:** GitHub posts that day's post to the AboutDogs Facebook Page and Instagram. It records each one in `posted.json`, so nothing is ever posted twice.

**To change or stop posts:**
- **Change a caption:** open the pull request → Files changed → … → Edit file, before merging.
- **Stop a week:** close its pull request, or add the label `hold`.
- **Skip one day after merging:** in `posts/<week>.json`, change that post's `"status"` to `"skip"`.

## One-time setup: the Meta access key (Andre, about 15 minutes)

Meta requires the account owner to make the key. Claude never sees or handles it. Before you start, Instagram @aboutdogscouk must already be linked to the AboutDogs Facebook Page.

### A. Create the Meta app

1. Go to **developers.facebook.com** and log in with the Facebook account that manages AboutDogs. If asked, register as a developer.
2. Click **My Apps → Create app**:
   - name: `AboutDogs Poster`
   - contact email: hello@aboutdogs.co.uk
   - use cases: tick **"Manage everything on your Page"** and **"Manage messaging & content on Instagram"**
   - business portfolio: "I don't want to connect a business portfolio yet" is fine
3. **Use cases → Customize:** add the permissions `pages_manage_posts`, `pages_read_engagement`, `instagram_basic` and `instagram_content_publish`. The Explorer in step B only offers permissions added here.
4. **App settings → Basic:**
   - Privacy policy URL: `https://app.aboutdogs.co.uk/privacy.html`
   - Category: Lifestyle
   - **Save changes**
5. Switch the app from **Development** to **Live** (Publish).

### B. Make the Page key

1. Open **developers.facebook.com/tools/explorer**. Set **Meta App** to AboutDogs Poster and **User or Page** to "Get User Access Token".
2. Add the permissions: `pages_show_list`, `pages_read_engagement`, `pages_manage_posts`, `instagram_basic`, `instagram_content_publish`, `business_management`.
3. Click **Generate Access Token**. In the pop-up, choose **only AboutDogs** (not Swiftie Fans) and the Instagram account **aboutdogscouk**.
4. Click the **(i)** next to the token, then **Open in Access Token Tool → Extend Access Token**. Copy the long-lived token.
5. Back in the Explorer:
   - Paste it into the Access Token box.
   - Run `me/accounts`.
   - Copy the `access_token` from the block with `"name": "AboutDogs"`. That is the **Page key**, and it doesn't expire.

### C. Put the key in GitHub

1. **github.com/biidakk/aboutdogs-social → Settings → Secrets and variables → Actions → New repository secret**.
2. Name `META_PAGE_TOKEN`; paste the Page key as the secret.
3. **Test:** go to **Actions → "Social: daily post" → Run workflow**, leave mode **check**, and click Run. A green tick and "Key OK … Instagram: @aboutdogscouk" means it works.

Treat the key like a password. If it ever leaks, change the Facebook password, which kills it, and repeat B and C.

## If something goes wrong

- **A failed daily run:** GitHub emails you. Open the run to see which platform failed. To retry, use **Run workflow → mode post**; platforms that already worked are skipped.
- **"Key has expired or was cancelled":** this happens after a Facebook password change, a removed app, or changed Page roles. Repeat B and C.
- **"Images not live yet":** the week's pull request isn't merged, or GitHub Pages is still publishing (it takes a minute or two).
- **API version:** set the repository variable `GRAPH_VERSION` (e.g. `v28.0`) when Meta retires v27.0.
