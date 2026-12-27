const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const scripts = ["flags.js", "twitch-message.js", "script.js"].map((filename) =>
	new vm.Script(fs.readFileSync(path.join(__dirname, "..", filename), "utf8"), { filename }),
);

async function RenderChat(params, anonymous = false) {
	const lookups = [];
	const flags = [];
	const elements = {};
	const message = {
		querySelector(selector) {
			return elements[selector] ??= { classList: new Set(), style: {}, innerText: "" };
		},
	};
	const context = vm.createContext({
		window: { location: { search: `?showAvatar=false&${params}` } },
		URLSearchParams,
		document: {
			body: { style: {} },
			documentElement: { style: { setProperty() {} } },
			getElementById(id) {
				if (id === "messageList")
					return { classList: new Set() };
				assert.equal(id, "messageTemplate");
				return { content: { cloneNode: () => message } };
			},
		},
		StreamerbotClient: class { on() {} },
		BetterPronounsJS: {
			async GetPronouns(login) {
				lookups.push(login);
				return "they/them";
			},
		},
		TwitchFlagsJS: {
			async GetFlagImageElement(userId) {
				flags.push(userId);
				return null;
			},
		},
	});
	for (const script of scripts)
		script.runInContext(context);
	let rendered;
	context.AddMessageItem = (item) => { rendered = item; };
	await context.TwitchChatMessage({
		text: "Hello",
		user: { id: "42", login: "viewer", name: "Viewer" },
		anonymous,
	});
	assert.equal(rendered.querySelector("#message").innerText, "Hello");
	return { lookups, flags, pronouns: rendered.querySelector("#pronouns") };
}

test("skips hidden Twitch chat pronouns without skipping flags", async () => {
	const { lookups, flags, pronouns } = await RenderChat("showPronouns=false");

	assert.deepEqual(lookups, []);
	assert.deepEqual(flags, ["42"]);
	assert.equal(pronouns.innerText, "");
	assert.equal(pronouns.classList.has("pronouns"), false);
});

test("looks up and displays Twitch chat pronouns by default", async () => {
	const { lookups, pronouns } = await RenderChat("");

	assert.deepEqual(lookups, ["viewer"]);
	assert.equal(pronouns.innerText, "they/them");
	assert.equal(pronouns.classList.has("pronouns"), true);
});

test("skips pronouns and flags for anonymous cheers", async () => {
	const { lookups, flags } = await RenderChat("showPronouns=true", true);

	assert.deepEqual(lookups, []);
	assert.deepEqual(flags, []);
});
