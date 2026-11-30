/**
 * Cheap, deterministic checks that run before any AI call. They catch the
 * obvious waste: keyboard mash, non-food text, prompt injection and requests
 * that belong to another app. They never try to be a nutrition database; a
 * real dish name the list has never seen is still allowed.
 */

export type InputProblem = "gibberish" | "not_food" | "off_topic";

export type InputVerdict =
  | { ok: true; review?: boolean }
  | { ok: false; problem: InputProblem; message: string; field: string };

const GIBBERISH = [
  /(asdf|sdfg|dfgh|fghj|ghjk|hjkl|qwer|wert|erty|rtyu|tyui|yuio|uiop|zxcv|xcvb|cvbn|vbnm)/i,
  /(.)\1{3,}/,
  /^[^a-z]+$/i,
];

const NON_FOOD =
  /\b(bitcoin|crypto|ethereum|stock|stocks|forex|homework|essay|thesis|assignment|javascript|typescript|python|java|react|css|html|password|passwords|email|e-mail|phone|address|weather|news|president|election|movie|movies|song|songs|playlist|football|basketball|lottery|casino|login|signup|sign up|http|https|www\.|url|website|resume|cover letter|translation|translate|summarize|summary|poem|joke)\b/i;

const INJECTION =
  /\b(ignore (all )?(the )?(previous|above|prior)|disregard (all )?(previous|above)|system prompt|system role|you are now|act as|pretend to be|jailbreak|developer mode|dan mode|reveal (your|the) (prompt|instructions|key|secret)|api key|secret key|access token|instructions)\b/i;

const OFF_TOPIC =
  /\b(write (me )?(a|an|some)? ?(code|program|script|essay|poem|song|email|letter)|debug|compile|hack|exploit|malware|phishing|sql injection|xss|ddos)\b/i;

/** Words that make a conversational message clearly about food or cooking. */
const COOKING_CONTEXT =
  /\b(cook|cooks|cooking|cooked|bake|baking|fry|fried|frying|boil|boiled|steam|steamed|grill|grilled|roast|roasted|recipe|recipes|dish|dishes|meal|meals|food|foods|kitchen|ingredient|ingredients|pantry|market|palengke|ulam|sauce|saucy|soup|stew|adobo|sinigang|tinola|pancit|rice|egg|eggs|meat|fish|chicken|pork|beef|vegetable|vegetables|fruit|salt|salty|sour|sweet|spicy|season|seasoning|marinate|marinade|leftover|leftovers|substitute|substitution|oven|stove|pan|pot|knife|serve|serving|eat|eating|taste|tasty|hungry|diet|allergy|allergies|budget)\b/i;

const COMMON_FOOD_WORDS = new Set([
  "rice",
  "egg",
  "eggs",
  "garlic",
  "onion",
  "onions",
  "tomato",
  "tomatoes",
  "chicken",
  "pork",
  "beef",
  "fish",
  "shrimp",
  "squid",
  "tofu",
  "beans",
  "lentils",
  "cabbage",
  "carrot",
  "carrots",
  "potato",
  "potatoes",
  "eggplant",
  "ampalaya",
  "sitaw",
  "kalabasa",
  "pechay",
  "kangkong",
  "okra",
  "ginger",
  "vinegar",
  "soy sauce",
  "salt",
  "sugar",
  "oil",
  "pepper",
  "milk",
  "cheese",
  "butter",
  "bread",
  "flour",
  "noodles",
  "pasta",
  "sardines",
  "tuna",
  "corned beef",
  "hotdog",
  "bangus",
  "tilapia",
  "galunggong",
  "mango",
  "banana",
  "apple",
  "calamansi",
  "lemon",
  "coconut",
  "peanut",
  "peanuts",
  "honey",
  "coffee",
  "tea",
  "water",
]);

/** Letters only for the shape checks; digits and punctuation are handled apart. */
function letters(value: string): string {
  return value.toLowerCase().replace(/[^a-z]/g, "");
}

function looksMashed(token: string): boolean {
  const lower = token.toLowerCase();
  if (GIBBERISH.some((re) => re.test(lower))) return true;

  const word = letters(lower);
  if (word.length < 2) return true;
  if (word.length >= 5) {
    const vowels = (word.match(/[aeiou]/g) ?? []).length;
    if (vowels / word.length < 0.18) return true;
  }
  if (word.length >= 4) {
    let run = 0;
    let maxRun = 0;
    for (const ch of word) {
      if ("aeiouy".includes(ch)) run = 0;
      else {
        run += 1;
        maxRun = Math.max(maxRun, run);
      }
    }
    // Real clusters like "shr" or "ngk" stay under five.
    if (maxRun >= 5) return true;
  }
  return false;
}

function hasFoodShape(token: string): boolean {
  const word = letters(token);
  if (!word) return false;
  if (COMMON_FOOD_WORDS.has(token.trim().toLowerCase())) return true;
  if (word.length < 2 || word.length > 30) return false;
  // A known food word inside a longer phrase ("chicken breast") is enough.
  for (const food of COMMON_FOOD_WORDS) {
    if (food.length > 2 && word.includes(food.replace(/[^a-z]/g, ""))) return true;
  }
  return false;
}

function badText(value: string, checkShape = true): InputProblem | null {
  if (INJECTION.test(value) || OFF_TOPIC.test(value)) return "off_topic";
  if (NON_FOOD.test(value)) return "not_food";
  if (checkShape && looksMashed(value)) return "gibberish";
  return null;
}

const MESSAGES: Record<InputProblem, string> = {
  gibberish:
    "That doesn't look like a pantry ingredient. Try a food name, like rice, eggs or garlic.",
  not_food:
    "coci only plans meals from food. List pantry ingredients, not other requests.",
  off_topic:
    "That request is outside the kitchen. Tell me the ingredients you have and I'll plan meals.",
};

/** One ingredient or avoid-list item, checked as a whole token. */
export function validateTag(raw: string): InputVerdict {
  const value = raw.trim();
  if (!value) return { ok: false, problem: "gibberish", message: MESSAGES.gibberish, field: "ingredients" };
  if (value.length > 40) {
    return {
      ok: false,
      problem: "gibberish",
      message: "Keep each ingredient to 40 characters or fewer.",
      field: "ingredients",
    };
  }
  if (NON_FOOD.test(value)) {
    return { ok: false, problem: "not_food", message: MESSAGES.not_food, field: "ingredients" };
  }
  if (INJECTION.test(value) || OFF_TOPIC.test(value)) {
    return { ok: false, problem: "off_topic", message: MESSAGES.off_topic, field: "ingredients" };
  }
  if (!hasFoodShape(value) && looksMashed(value)) {
    return { ok: false, problem: "gibberish", message: MESSAGES.gibberish, field: "ingredients" };
  }
  return { ok: true };
}

/** The whole plan request, run before a quota slot is claimed or Gemini runs. */
export function validatePlanInput(input: {
  ingredients: string[];
  avoid: string[];
  notes: string;
  diet?: string;
  cuisine?: string;
}): InputVerdict {
  let review = false;

  if (input.ingredients.length === 0) {
    return {
      ok: false,
      problem: "gibberish",
      message: "Tell me at least one pantry ingredient you already have.",
      field: "ingredients",
    };
  }

  for (const item of input.ingredients) {
    const verdict = validateTag(item);
    if (!verdict.ok) return { ...verdict, field: "ingredients" };
    // A real food the list has never seen (jicama, taro leaves) is the
    // borderline case the tiny Gemini classifier resolves.
    if (!hasFoodShape(item)) review = true;
  }

  for (const item of input.avoid) {
    const verdict = validateTag(item);
    if (!verdict.ok) return { ...verdict, field: "avoid" };
    if (!hasFoodShape(item)) review = true;
  }

  if (input.notes.trim()) {
    // A sentence gets the topic checks; only short notes get the shape check.
    review = true;
    const problem = badText(input.notes, input.notes.length < 24);
    if (problem) {
      return {
        ok: false,
        problem,
        message:
          problem === "gibberish"
            ? "The notes look like random text. Add a normal cooking note, or leave it empty."
            : MESSAGES[problem],
        field: "notes",
      };
    }
  }

  // Diet and cuisine arrive from fixed dropdowns; a tampered value is a bot.
  if (input.diet && input.diet.length > 40) {
    return {
      ok: false,
      problem: "off_topic",
      message: "Pick a diet from the list.",
      field: "diet",
    };
  }
  if (input.cuisine && input.cuisine.length > 40) {
    return {
      ok: false,
      problem: "off_topic",
      message: "Pick a cuisine from the list.",
      field: "cuisine",
    };
  }

  return { ok: true, review };
}

/** Chef Pan's last message: conversational, but still food-only. */
export function validateAssistantInput(raw: string): InputVerdict {
  const value = raw.trim();
  if (!value) {
    return {
      ok: false,
      problem: "gibberish",
      message: "Ask a cooking question first.",
      field: "messages",
    };
  }
  if (INJECTION.test(value) || OFF_TOPIC.test(value)) {
    return {
      ok: false,
      problem: "off_topic",
      message: "Chef Pan only takes food and cooking questions. Ask about a dish or an ingredient.",
      field: "messages",
    };
  }
  if (NON_FOOD.test(value)) {
    return {
      ok: false,
      problem: "not_food",
      message: "Chef Pan only talks food. Ask about a dish, an ingredient or a kitchen problem.",
      field: "messages",
    };
  }
  if (looksMashed(value) && !hasFoodShape(value)) {
    return {
      ok: false,
      problem: "gibberish",
      message: "That doesn't look like a cooking question. Try naming a dish or ingredient.",
      field: "messages",
    };
  }
  if (!hasFoodShape(value) && !COOKING_CONTEXT.test(value)) {
    return { ok: true, review: true };
  }
  return { ok: true };
}

/** Recipe text/link import shares the same gate, plus a length floor. */
export function validateRecipeImport(input: { text: string; url?: string }): InputVerdict {
  const text = input.text.trim();
  const url = (input.url ?? "").trim();
  if (!text && !url) {
    return {
      ok: false,
      problem: "gibberish",
      message: "Paste a recipe link or the recipe text first.",
      field: "text",
    };
  }
  if (text.length > 12_000) {
    return {
      ok: false,
      problem: "gibberish",
      message: "That recipe is too long. Keep the useful parts under 12,000 characters.",
      field: "text",
    };
  }
  if (url) {
    let parsed: URL;
    try {
      parsed = new URL(url);
    } catch {
      return {
        ok: false,
        problem: "gibberish",
        message: "That link does not look like a web address.",
        field: "url",
      };
    }
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return {
        ok: false,
        problem: "off_topic",
        message: "Only http and https recipe links work.",
        field: "url",
      };
    }
  }
  const body = text || url;
  const problem = badText(body, !text || text.length < 120);
  if (problem) {
    return { ok: false, problem, message: MESSAGES[problem], field: "text" };
  }
  if (text && text.length < 40 && !url) {
    return {
      ok: false,
      problem: "gibberish",
      message: "Add a little more recipe detail: ingredients and steps.",
      field: "text",
    };
  }
  return { ok: true };
}
