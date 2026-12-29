/** Guide articles, shown on the landing page, /guides and /guides/[slug]. */
export interface Guide {
  slug: string;
  category: string;
  title: string;
  summary: string;
  sections: { heading: string; body?: string; points?: string[] }[];
}

export const GUIDES: Guide[] = [
  {
    slug: "check-a-used-iphone",
    category: "Buying",
    title: "How to check a used iPhone before you release payment",
    summary: "A simple checklist to work through while your money is still held in escrow.",
    sections: [
      {
        heading: "Before you pay",
        body: "Agree the details in the deal itself, so there is something to check the phone against later.",
        points: [
          "Ask for the exact model, storage size, colour and battery health.",
          "Ask for clear photos of the front, back and edges, and the About screen in Settings.",
          "Choose an inspection period that gives you time to test everything. Three days suits most phones.",
        ],
      },
      {
        heading: "When it arrives",
        points: [
          "Film yourself opening the parcel. If something is wrong, the video is useful evidence.",
          "Compare the serial number in Settings › General › About with the one the seller gave you.",
          "Dial *#06# to see the IMEI, and check it matches the one in Settings.",
        ],
      },
      {
        heading: "Make sure it isn’t locked",
        body: "A phone still linked to someone else’s Apple Account can be locked again later. The seller should sign out and erase it before sending. If setup asks for the previous owner’s account, don’t confirm that you are happy with the phone.",
      },
      {
        heading: "Test the basics",
        points: [
          "Make a call with your own SIM, and check Wi-Fi and Bluetooth.",
          "Try Face ID or Touch ID, every camera, the speakers and the microphone.",
          "Charge it, and look at Battery Health in Settings.",
          "Check Parts and Service History in the About screen, if it appears, for replaced parts.",
        ],
      },
      {
        heading: "Then decide",
        body: "If everything matches, confirm and release the payment. If it doesn’t, message the seller in the deal chat first, and raise a dispute before your inspection period ends. The money stays on hold while it is reviewed.",
      },
    ],
  },
  {
    slug: "spot-an-instagram-scam",
    category: "Safety",
    title: "7 signs an Instagram vendor might be a scam",
    summary: "One sign alone may mean nothing. Several together are a good reason to walk away.",
    sections: [
      { heading: "1. The price is far below everyone else’s", body: "A small discount is normal. A nearly new phone at half the usual price is bait." },
      { heading: "2. You are being rushed", body: "“Someone else is paying now” is meant to stop you from checking. A real seller can wait an hour." },
      { heading: "3. The photos aren’t theirs", body: "Ask for a new photo of the item next to a handwritten note with today’s date. Excuses are a warning." },
      { heading: "4. The account looks hollow", body: "Look for a recent name change, many followers but few real comments, or comments switched off." },
      { heading: "5. The bank account name doesn’t match", body: "If the account belongs to someone unrelated to the business, ask why before you send anything." },
      { heading: "6. They won’t answer simple questions", body: "Someone who has the item can tell you its condition, size or serial number." },
      { heading: "7. They refuse any protected payment", body: "An honest seller may have questions about escrow. Someone who insists on a direct transfer and nothing else is asking you to take all the risk." },
      {
        heading: "If you have already paid",
        body: "Contact your bank straight away, keep every message and receipt, and report the account to Instagram and the police. Acting quickly gives you the best chance.",
      },
    ],
  },
  {
    slug: "set-milestones-clients-agree-to",
    category: "Freelancers",
    title: "Setting milestones clients will actually agree to",
    summary: "How to split a project so that you get paid along the way and your client always knows what they are paying for.",
    sections: [
      { heading: "Tie each milestone to something they can see", body: "“Homepage design in Figma, with two rounds of changes” is easy to approve. “50% of the work” is not." },
      {
        heading: "Keep the first one small",
        body: "A short first stage lets both sides build trust. For a ₦300,000 website, you could split it like this:",
        points: ["Design: ₦80,000", "Build: ₦150,000", "Launch and handover: ₦70,000"],
      },
      { heading: "Say what “done” means", body: "Write down what you will deliver, how many changes are included and what counts as extra. Put it in the deal, not only in a chat elsewhere." },
      { heading: "Agree how quickly they will review", body: "Work often stalls while waiting for feedback. Agree a review time at the start, such as three days for each stage." },
      { heading: "Start when the money is in place", body: "With escrow, the client funds the deal before you begin, and each stage is paid out as they approve it. You know the budget is real, and they know you are paid only for finished work." },
    ],
  },
];
