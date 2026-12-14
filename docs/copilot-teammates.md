# Copilot Teammates

A teammate is an AI helper you set up for one kind of work, such as running your week, editing in your brand voice, or keeping family plans straight. Each teammate has its own instruction, remembers the rules you give it, and keeps its own chats, so personal and business stay apart.

![Two teammates answer the same question: Nora with family plans, Kai with client work](https://images.brevilabs.com/newsletters/2026-11-copilot-teammates/personal-business-apart-8267aacb.png)

Copilot Teammates requires Plus and works in Copilot Chat on desktop. Without a Plus license, choose **Add a teammate** or **New teammate** to see plans or enter your license key. Choose a locked teammate to see its profile.

## Make a teammate yourself

1. On the Copilot Chat home, choose **Add a teammate**. If you already have teammates, open the teammate menu above the input and choose **New teammate**.
2. Fill in **Name**, an optional **Title**, and **What _name_ handles**: in your own words, what the teammate does, where things live in your vault, and how it should talk.
3. Click the face to pick another one, or **Upload image** to use your own.
4. Pick a **Model**, then click **Create**.

The first time, the dialog is filled in as **Coco**, a chief of staff who knows your whole vault. Change anything you like, or click **Create** as is.

![The New teammate dialog filled in as Coco](https://images.brevilabs.com/newsletters/copilot-docs/copilot-teammates/teammates-new-teammate-dialog-3850cfce.png)

## Make a teammate from a chat

You can also describe the teammate in any chat and let Copilot or a teammate write it for you.

1. Send a message such as "I need a writing editor called Maya who cuts AI slop from my posts."
2. A **New teammate draft** card shows the name, title, and instruction. Ask for changes in the chat and the card updates.
3. Click **Review and create…**, check the dialog, pick a face and a model, and click **Create**.

Nothing is created until you click **Create**. **Not now** removes the card.

![Asking for a writing editor in chat, reviewing the draft, and creating Maya](https://images.brevilabs.com/newsletters/2026-11-copilot-teammates/first-teammate-eb8a1e4c.webp)

## Talk to a teammate

Choose a teammate from the menu above the input on the Copilot Chat home and send a message. You can also run **Start a chat with a teammate** from the command palette.

At the top of a chat, hover over the teammate's face to see its name and title, or click it to open its profile. To find earlier chats with that teammate, choose **All chats** on the home, then **Filter chats** and the teammate's name.

To start new chats with a particular teammate, open the teammate menu, hover over the teammate, and choose **More actions** → **Set as default**. If the default teammate can't chat on this device, Copilot picks the first available teammate. When none is available, you can chat with Copilot.

## Pin a teammate

Open the teammate menu, hover over a teammate, and choose **More actions** → **Pin** or **Unpin**. You can also pin a teammate from its profile.

The menu lists pinned teammates first, in the order you pinned them, followed by the rest by name. The `@` menu lists teammates in the same order. The pin is saved as a `pinnedAt` property in the teammate's `instructions.md`, so it syncs with your vault.

## Get a second opinion

Type `@` and a teammate's name in any chat to ask that teammate, for example `@Maya does the launch email sound like us?`. Teammates are listed under **Teammates** in the `@` menu.

1. The teammate you're chatting with shows **Messaged** with the other teammate's face, and you can keep chatting while it works.
2. When the reply is ready, **Message from** shows, followed by the reply and your current teammate's own view.
3. Click **Messaged** or **Message from** to read the whole exchange between the two teammates.

![Typing @Maya in Coco's chat, Coco messaging Maya, and Maya's reply coming back](https://images.brevilabs.com/newsletters/copilot-docs/copilot-teammates/ask-teammate-second-opinion-2cc26687.webp)

A teammate answers in its own way. Socrates, for example, asks questions instead of giving a verdict:

![Socrates answers with three questions about a newsletter draft](https://images.brevilabs.com/newsletters/2026-11-copilot-teammates/second-opinion-socrates-8e5c836f.png)

More you can do:

- Ask several teammates at once: `@Maya @Leo does the $8k launch budget hold up?`
- Follow up: mention the same teammate again in the same chat and it picks up where it left off.
- Check in: "How's Maya doing?"
- Change course or stop: "Tell Maya to skip the outro." or "Tell Maya to stop."

If you change a teammate’s **Model** in its profile, it finishes any work in progress on the original model. The next time you ask, even after a failed reply, it uses the new model. Switching models within the same agent keeps the earlier exchange. Switching agents, for example from OpenCode to Claude, starts a fresh chat for that teammate.

## Ask a teammate to remember

Tell the teammate a rule in plain words, such as "Remember this: when you list open work, put an owner next to each item." The chat shows **_name_ remembered** with the rule. Click it to see the whole rule, then click **MEMORY** to open the teammate's memory at that rule.

![Coco remembered, opened to show the rule and the MEMORY row](https://images.brevilabs.com/newsletters/copilot-docs/copilot-teammates/teammates-remembered-38e05701.png)

- The teammate follows the rule from its next chat.
- To change a rule, say the new one, such as "Stop with the bullets. Write summaries as short paragraphs." The chat shows **_name_ replaced a rule**.
- You can also give a rule through a mention: `@Maya from now on, flag video length first.`
- In **Plan** mode, teammates don't save rules.

To see or edit every rule, open the teammate's profile and click **Rules _name_ remembers**.

## Update a teammate's instruction

The instruction is the description the teammate reads at the start of every chat. Only you change it.

1. Click the teammate's face at the top of its chat, or choose **More actions** → **Edit profile** in the teammate menu.
2. Click **What _name_ handles**. The instruction opens as a note.
3. Edit the note.

![Coco's profile with What Coco handles and Rules Coco remembers](https://images.brevilabs.com/newsletters/copilot-docs/copilot-teammates/teammates-profile-1e598b14.png)

![Coco's instruction open as a note next to her profile](https://images.brevilabs.com/newsletters/copilot-docs/copilot-teammates/teammates-instruction-file-0e4e3358.png)

New chats use the new instruction; chats already open keep the one they started with. If you ask a teammate to change its own instruction, it replies with an **Open instruction** link instead. Keep the instruction under 4,000 characters; the profile shows it in orange when it's longer than the teammate follows well.

On the profile you can also rename the teammate, change its title, face, and model, **Pin** it, start a **New chat with _name_**, or delete it. Deleting a teammate moves its chats to **All chats** → **Archive**.
