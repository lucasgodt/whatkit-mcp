import { WhatKit } from "@whatkit/sdk";

const whatkit = new WhatKit(process.env["WHATKIT_API_KEY"] ?? "");
const channelId = process.env["WHATKIT_CHANNEL_ID"] ?? "";

// Read before you write. The update leaves out what you do not mention, so
// knowing what is there is how you decide what to touch — and a number
// connected through Embedded Signup starts with nothing at all.
const before = await whatkit.channels.profile(channelId);
if (before.error) {
  console.error(`${before.error.code}: ${before.error.message}`);
} else {
  console.log(`about is currently ${before.data.about ?? "(empty)"}`);
}

// A field you omit is left alone; a field you send as null is cleared.
// `picture_url` is a link we fetch and hand to Meta — square, 192×192 or
// larger. We never store the bytes.
const { data, error } = await whatkit.channels.updateProfile(channelId, {
  about: "Comida caseira, entregue na sua porta.",
  website: "https://example.com",
  vertical: "RESTAURANT",
  picture_url: "https://example.com/logo-640.png",
});

if (error) {
  // Meta judges the lengths and formats, and this is Meta's own sentence.
  console.error(`${error.code}: ${error.message}`);
} else {
  console.log(`photo is ${data.picture_url === null ? "unset" : "set"}`);
}

// The display name is a SEPARATE call, because it carries a risk the rest
// of the profile does not: if Meta routes the name into review, the number
// refuses every send until it clears.
const named = await whatkit.channels.requestDisplayName(channelId, {
  name: "Chefinho",
});

if (named.error) {
  console.error(`${named.error.code}: ${named.error.message}`);
} else {
  // Not a rename. `new_name_status` is what actually happened, and the name
  // in use has usually not changed yet.
  console.log(`asked for ${named.data.requested}: ${named.data.new_name_status}`);
}
