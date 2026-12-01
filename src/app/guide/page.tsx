import type { Metadata } from "next";
import Link from "next/link";
import Masthead from "@/components/Masthead";
import Footer from "@/components/Footer";
import BackButton from "@/components/BackButton";
import BackToTop from "@/components/BackToTop";

export const metadata: Metadata = {
  title: "How to use coci",
  description:
    "A short walkthrough: stock the pantry, draft a plan, shop the list, file the recipes, and understand the peso estimates.",
};

function Step({
  n,
  title,
  children,
}: {
  n: string;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="mt-8 border-t border-line pt-6">
      <h2 className="font-display text-xl font-semibold">
        <span aria-hidden="true" className="mr-2 text-sun">
          {n}
        </span>
        {title}
      </h2>
      <div className="mt-2 space-y-3 text-[15px] leading-relaxed text-ink-soft">
        {children}
      </div>
    </section>
  );
}

function LinkPill({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className="inline-flex min-h-9 items-center rounded-full bg-paper-deep px-3.5 text-sm font-bold text-herb transition-colors active:opacity-70 hover:bg-line"
    >
      {children}
    </Link>
  );
}

export default function GuidePage() {
  return (
    <>
      <Masthead />
      <main id="pp-main" className="mx-auto max-w-2xl px-5 pb-24 pt-6 text-[15px]">
        <BackButton fallbackHref="/" label="Back home" />
        <h1 className="mt-2 font-display text-3xl font-semibold">How to use coci</h1>
        <p className="mt-2 text-sm text-mute">
          Five minutes end to end. Everything you type in one place shows up in the next
          one: the pantry feeds the planner, the planner feeds the kitchen board, the
          shopping list and your cookbook.
        </p>

        <div className="mt-6 rounded-sm border-l-4 border-herb bg-paper-deep px-4 py-3">
          <p className="text-sm font-bold">The loop</p>
          <p className="mt-1 text-sm text-mute">
            Pantry → plan → save → grocery list → cook → pantry again. Recipes are the
            dishes you picked up along the way.
          </p>
        </div>

        <Step n="1" title="Stock your pantry">
          <p>
            Open{" "}
            <Link href="/pantry" className="font-bold text-herb underline underline-offset-4">
              Pantry
            </Link>{" "}
            and list what is actually in the kitchen: rice, eggs, garlic, whatever is
            there. Give a rough amount if you know it (&ldquo;1 kg&rdquo;,
            &ldquo;6 pieces&rdquo;) and a kind so the shelf groups itself.
          </p>
          <p>
            Signed in, the shelf syncs to your account, so the same list opens on your
            phone at the market. Signed out, it stays on this device.
          </p>
          <p>
            The planner also pulls this shelf in automatically. You do not have to retype
            it on the home page.
          </p>
          <div className="flex flex-wrap gap-2 pt-1">
            <LinkPill href="/pantry">Open the pantry</LinkPill>
          </div>
        </Step>

        <Step n="2" title="Write a meal plan">
          <p>
            On the{" "}
            <Link href="/#planner" className="font-bold text-herb underline underline-offset-4">
              home planner
            </Link>
            , check the ingredients list (it starts from your pantry shelf), then set
            people per meal, days, a budget in pesos, diet rules, cuisine and any notes.
            Press <strong>Write my meal plan</strong>.
          </p>
          <p>
            You get breakfast, lunch and dinner for each day, with a full recipe for every
            dish: ingredients scaled to your servings, an ordered method, prep time, and a
            rough calorie estimate. Below it is the shopping list of only the missing
            pieces.
          </p>
        </Step>

        <Step n="3" title="Save it: three shelves update at once">
          <p>
            <strong>Save to my kitchen</strong> does more than bookmark the plan:
          </p>
          <ul className="list-disc space-y-1.5 pl-5">
            <li>
              The plan lands on your{" "}
              <Link href="/saved" className="font-bold text-herb underline underline-offset-4">
                kitchen board
              </Link>
              , where you can pin, search, print, export or share it.
            </li>
            <li>
              The ingredients you gave the planner are added to your{" "}
              <Link href="/pantry" className="font-bold text-herb underline underline-offset-4">
                pantry
              </Link>{" "}
              (duplicates are skipped).
            </li>
            <li>
              Every dish in the plan is filed in{" "}
              <Link href="/recipes" className="font-bold text-herb underline underline-offset-4">
                My recipes
              </Link>
              , so the cookbook fills up as you plan.
            </li>
            <li>
              The missing items appear in{" "}
              <Link href="/groceries" className="font-bold text-herb underline underline-offset-4">
                Groceries
              </Link>{" "}
              as a tick-off list for that plan.
            </li>
          </ul>
        </Step>

        <Step n="4" title="Shop with the grocery list" >
          <span id="groceries" className="sr-only">
            Groceries
          </span>
          <p>
            In Groceries, pick the plan at the top. Each line is one thing to buy, with the
            quantity and an estimated price.
          </p>
          <ul className="list-disc space-y-1.5 pl-5">
            <li>
              <strong>Tick a line</strong> to cross it out. Progress is kept on this device
              and, signed in, on your account across phones. The bar and the
              &ldquo;left to buy&rdquo; total update as you go.
            </li>
            <li>
              <strong>Edit a line</strong> with the pencil: fix the name, the amount, or
              the price when the market disagrees. The plan total follows the line.
            </li>
            <li>
              <strong>Add an item</strong> for anything extra you want to pick up. Give it
              a name and the price is filled from the local market table if you leave it
              blank.
            </li>
            <li>
              <strong>Remove a line</strong> with the bin (or swipe it away on a phone) if
              you already have it or changed your mind.
            </li>
            <li>
              <strong>After paying,</strong> press <strong>Move picked to pantry</strong>.
              Everything you ticked lands on the pantry shelf, so the next plan knows you
              own it.
            </li>
            <li>
              <strong>Copy</strong> sends the list as plain text (ticks included) to any
              chat app; <strong>Print</strong> makes a paper copy for the palengke.
            </li>
          </ul>
        </Step>

        <Step n="5" title="Cook from your recipes">
          <p>
            My recipes holds two kinds of pages: the dishes filed automatically when you
            save a plan, and anything you add by hand or import from pasted text. Tap the
            heart to favorite a dish, and use a recipe&rsquo;s page to pour its ingredients
            back into the planner.{" "}
            <LinkPill href="/recipes">Open My recipes</LinkPill>
          </p>
        </Step>

        <Step n="6" title="What grocery trips are for">
          <p>
            The plan total is an <em>estimate</em>: what the list should cost at
            metro-Manila market prices. A <strong>grocery trip</strong> is what you
            actually paid at the till. Recording one after a market run puts the receipt
            next to the estimate, so over a few weeks you can see whether your planning is
            realistic or whether prices moved. It is a reality check, not a second budget.
          </p>
          <p>
            Trips live at the top of your{" "}
            <Link href="/saved" className="font-bold text-herb underline underline-offset-4">
              kitchen board
            </Link>{" "}
            when you are signed in: enter the total spent and where, and it is kept with the
            date. The board also shows the six-week estimate from your saved plans so the
            two numbers can be compared.
          </p>
        </Step>

        <Step n="7" title="Why a total can be ₱0">
          <p>
            A plan shows <strong>₱0 groceries to buy</strong> when its shopping list is
            empty, which happens when the dishes can be cooked from what you already own.
            That is the good case, not a broken price. The plan now says so directly and
            shows the estimated value of the pantry stock it uses, so the meal still has a
            number attached.
          </p>
          <p>
            A list with items always carries a price per line: the model&rsquo;s estimate
            when it gave one, otherwise the local market table. Saved plans from before the
            cost fields existed are repaired the next time you open them.
          </p>
        </Step>

        <Step n="8" title="Where your data lives">
          <p>
            Signed in: plans, pantry, recipes, grocery ticks and trips live in your
            account, protected so only you can read them. Signed out: plans and pantry stay
            on this device. You can download a full JSON copy or erase everything from{" "}
            <Link href="/settings" className="font-bold text-herb underline underline-offset-4">
              Account settings
            </Link>
            .
          </p>
        </Step>

        <section className="mt-8 border-t border-line pt-6">
          <h2 className="font-display text-xl font-semibold">Quick answers</h2>
          <dl className="mt-3 space-y-4 text-sm">
            {[
              [
                "I typed ingredients into the planner; why was the pantry empty?",
                "It no longer is. Pulling the pantry into the planner and stocking the pantry from a saved plan are both wired now; existing plans are not rewritten, so save one plan once and its pantry list appears.",
              ],
              [
                "Can I cross things out at the market?",
                "Yes. Tick the circle to cross a line off; the tick syncs to your account. Tap it again to un-tick.",
              ],
              [
                "Can I edit a grocery line after buying?",
                "Yes: pencil to edit name, amount or price, bin to remove, and Move picked to pantry to stock what you bought.",
              ],
              [
                "Why does a plan show ₱0?",
                "Its shopping list is empty because the pantry covered the dishes. The plan now labels that case and shows the pantry value used.",
              ],
              [
                "Do prices match my suki?",
                "They are metro-Manila market averages, not a quotation. Edit any line to your real price and the totals follow.",
              ],
            ].map(([q, a]) => (
              <div key={q}>
                <dt className="font-bold">{q}</dt>
                <dd className="mt-1 text-mute">{a}</dd>
              </div>
            ))}
          </dl>
        </section>

        <p className="mt-8 text-sm text-mute">
          Still stuck?{" "}
          <Link href="/help" className="font-bold text-herb underline underline-offset-4">
            Help and feedback
          </Link>{" "}
          has the full FAQ and a form that reaches the developer.
        </p>
      </main>
      <BackToTop />
      <Footer />
    </>
  );
}
