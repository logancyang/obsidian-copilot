# Share agent work on OpenArtifacts

Turn a note into a web page you can send to someone who doesn't use Obsidian. They read it in a browser, leave comments, and your agent can work through the comments with you.

Publishing requires Plus. People you share with don't need it.

## Publish from a chat

1. Open the note and ask, for example, "Publish this note to OpenArtifacts."
2. The agent turns the note into a web page. The page opens in your browser, already signed in.
3. To let people in, click **Share** on the page. Invite them by email, or choose **Anyone with the link**.

A page your agent publishes is private until you share it. To invite someone in the same step, name them: "Publish this note and share it with `sam@example.com`."

Ask again after you edit the note to update the same page. The link is saved in the note's `openartifacts` property.

You can also publish an existing HTML file. Images and styles stored beside the file aren't included, and publishing the file again makes a new page. Keep the link if you want to update or withdraw it later.

## Publish without a chat

1. Open a note and run **Publish file to OpenArtifacts** from the command palette.
2. Choose who can open it: **Anyone with the link** or **Only those invited**.
3. Click **Yes, publish**, then **Copy**.

![The Share with OpenArtifacts dialog with Anyone with the link selected](https://images.brevilabs.com/newsletters/copilot-docs/openartifacts/share-dialog-adbd58f9.png)

Run the command again on a published note to update it, change who can open it, copy or open the link, or delete the page. Invite people with the **Share** button on the page.

## Work through comments

Ask the agent to "address the comments on this page." It lists the open comments, edits the note, publishes the update, then replies to each comment it handled and resolves it. Comments that need your decision stay open.

## Manage who can open a page

Ask the agent to:

- Add or remove a person.
- Show who has access and who asked for it.
- Approve or decline a request.
- Let someone read without commenting.
- Withdraw the page. It confirms with you first.

Invited people sign in with the address you invited and can comment. People who open a public link can't.

To get an email when someone comments or asks for access, click **Link account** the first time Copilot offers it. Copilot offers once per vault.

## Turn OpenArtifacts on or off

OpenArtifacts is on by default. To turn it off, open **Settings → Copilot → Plus** and turn off **OpenArtifacts**. Agents can't publish or manage pages, and the **Publish file to OpenArtifacts** command is hidden.

## If your plan ends

Private pages stay private and invited people keep access. Agents can't work with your pages until you renew. You can still remove people, decline requests and make a page public. Making a page private, inviting someone or publishing needs an active plan.

## What's shared with Copilot

Nothing is published until you ask an agent to publish or click **Yes, publish**. Then Copilot sends OpenArtifacts, a Brevilabs service:

- The page's title and content, including the images in the note.
- The email addresses of people you invite.
- Replies an agent writes to comments.

OpenArtifacts stores the page, its comments and who can open it, so the link keeps working until you delete the page.

See [what each Plus feature shares](copilot-plus-and-self-host.md#what-each-plus-feature-shares).
