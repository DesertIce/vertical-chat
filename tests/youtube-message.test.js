const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const overlayScript = fs.readFileSync(path.join(__dirname, "..", "script.js"), "utf8");
const imageUrl = "https://example.invalid/smile.png";

function RenderMessage({ showMessage, furryMode }) {
	const handlers = new Map();
	const message = {
		innerHTML: "",
		set innerText(text) {
			this.innerHTML = text;
		},
	};
	const username = { style: {} };
	const badges = [];
	const fields = {
		"#message": message,
		"#username": username,
		"#badgeList": { appendChild: badge => badges.push(badge) },
	};
	const instance = { querySelector: selector => fields[selector] };
	const elements = {
		messageList: { classList: { add() {} } },
		messageTemplate: { content: { cloneNode: () => instance } },
	};
	const search = new URLSearchParams({
		showMessage,
		furryMode,
		showAvatar: false,
		showPlatform: false,
		showTimestamps: false,
	});
	const context = vm.createContext({
		window: { location: { search: search.toString() } },
		URLSearchParams,
		URL,
		document: {
			body: { style: {} },
			documentElement: { style: { setProperty() {} } },
			getElementById: id => elements[id],
		},
		Image: class {
			style = {};
			classList = { add() {} };
		},
		StreamerbotClient: class {
			on(event, handler) {
				handlers.set(event, handler);
			}
		},
	});
	// Keep the translator's random suffixes out of the expected text.
	vm.runInContext("Math.random = () => 0.5", context);
	vm.runInContext(overlayScript, context);
	const items = [];
	context.AddMessageItem = item => items.push(item);

	const data = {
		eventId: "message-1",
		user: { id: "user-1", name: "Reader", isModerator: true },
		message: "Hello :)",
		emotes: [{ name: ":)", imageUrl }],
	};
	handlers.get("YouTube.Message")({ data });

	assert.deepEqual(items, [instance]);
	return { message, username, badges };
}

for (const furryMode of [false, true]) {
	test(`hides YouTube text and emotes but keeps the username and badge with furryMode=${furryMode}`, () => {
		const { message, username, badges } = RenderMessage({ showMessage: false, furryMode });

		assert.equal(message.innerHTML, "");
		assert.equal(username.innerText, "Reader");
		assert.deepEqual(badges.map(badge => badge.src), ["icons/badges/youtube-moderator.svg"]);
	});

	test(`shows YouTube text and emotes with furryMode=${furryMode}`, () => {
		const { message } = RenderMessage({ showMessage: true, furryMode });
		const text = furryMode ? "hewwo" : "Hello";

		assert.equal(message.innerHTML, `${text} <img src="${imageUrl}" class="emote"/>`);
	});
}
