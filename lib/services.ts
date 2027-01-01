import type { IconName } from "@/components/Icon";
import { DEPARTMENT_PHOTOS, IDEA_PHOTOS, NEED_PHOTOS, type HomePhoto } from "@/lib/home-photos";

/**
 * One page for each IT service Deed sells (Brian, 1 Jan 2027: all six). They say how the work is done and what
 * it covers; prices, response times and dates are agreed on the quotation, so none is promised here.
 */
export interface ServicePage {
  slug: string;
  /** The card on /services this page belongs to. */
  id: "support" | "cctv" | "network" | "devices" | "repairs" | "software" | "disposal";
  name: string;
  metaTitle: string;
  description: string;
  h1: string;
  sub: string;
  photo: HomePhoto;
  proof: [IconName, string][];
  /** What is covered. */
  coverTitle: string;
  cover: [string, string][];
  steps: [string, string][];
  adviceTitle: string;
  advice: [string, string][];
  faqs: { q: string; a: string; href?: string }[];
  /** Which quote form it opens, and the choice already made on it. */
  form: { kind: "it_service" | "business"; choice: string; placeholder: string; cta: string };
  second?: { href: string; label: string };
  /** What a visit costs the customer, said beside the form (Brian, 1 Jan 2027: site visits are charged). */
  visitNote?: string;
  /** Equipment shown from today's catalogue. */
  department?: { slug: string; title: string };
}

const SITE_VISITS_CHARGED = "Site visits are charged. We tell you the fee before we come, so you can decide first.";

export const SERVICE_PAGES: ServicePage[] = [
  {
    slug: "it-support",
    id: "support",
    name: "IT support contracts",
    metaTitle: "Managed IT support for offices in Nairobi",
    description: "Outsourced IT support for Nairobi offices on a monthly agreement: help desk, site visits, updates and backups, with written response times. Ask Deed for a quotation.",
    h1: "Managed IT support for your office",
    sub: "One team to call when a laptop, printer, email account or network stops working, and to keep them from stopping in the first place.",
    photo: DEPARTMENT_PHOTOS["it-services"]!,
    proof: [["headset", "Help desk and site visits"], ["check", "Monthly agreement"], ["clock", "Response times in writing"], ["wallet", "Priced for your office"]],
    coverTitle: "What the agreement can cover",
    cover: [
      ["Help for your staff", "Someone to call or write to when something breaks, with each request logged until it's closed."],
      ["Site visits", "A technician at your office when it can't be fixed from a distance, and for planned checks."],
      ["Updates and security", "Windows and antivirus kept up to date on every machine."],
      ["Backups", "Your files copied on a schedule, and checked that they can be restored."],
      ["Accounts and email", "New staff set up, and access closed for those who leave."],
      ["Equipment", "A list of what you have, and quotations when something needs replacing."],
    ],
    steps: [
      ["We look at what you have", "How many people, devices and sites, and what goes wrong most often."],
      ["You get a written offer", "What's covered, what isn't, how fast we respond and the monthly fee."],
      ["We take it on", "We list your equipment and accounts and fix what's urgent first."],
      ["We keep it running", "Your team contacts us, and we account for the work each month."],
    ],
    adviceTitle: "Hire someone, or outsource?",
    advice: [
      ["Outsourcing tends to suit smaller offices", "You share a team's time and skills instead of paying a full salary for work that comes in bursts."],
      ["Your own IT officer makes sense", "When there's enough daily work to fill the job, or systems that need someone in the building all day."],
      ["Many offices do both", "An in-house person handles the day to day, and an outside team covers leave, projects and the harder problems."],
    ],
    faqs: [
      { q: "How much does IT support cost?", a: "It depends on how many people, devices and sites we look after, and what the agreement covers. Tell us those and we'll send a monthly price in writing." },
      { q: "How fast do you respond?", a: "Response times are agreed with you and written into the contract, with urgent problems ahead of small ones." },
      { q: "Do you support equipment we didn't buy from Deed?", a: "Yes. Tell us what you have. We'll list it before we start and say if anything needs attention." },
      { q: "Do you charge for site visits?", a: "Yes. A one-off visit is charged, and we tell you the fee before we come. On a monthly agreement, the visits it includes are written into the contract." },
      { q: "We only need help once. Do we need a contract?", a: "No. Ask for a quotation for the job itself." },
    ],
    form: { kind: "it_service", choice: "IT support contract", placeholder: "For example: 20 staff in one office in Westlands, Microsoft 365, two printers, and the Wi-Fi keeps dropping.", cta: "Ask for a quotation" },
    visitNote: SITE_VISITS_CHARGED,
  },
  {
    slug: "cctv-installation",
    id: "cctv",
    name: "CCTV installation",
    metaTitle: "CCTV installation in Nairobi: survey, supply and fitting",
    description: "CCTV cameras supplied and installed in Nairobi for offices, shops and homes: site survey first, a written quotation, and viewing on your phone. Ask Deed for a quotation.",
    h1: "CCTV, surveyed and installed",
    sub: "We look at the site first, then quote for the cameras, recorder and cabling it really needs, and show you how to watch it from your phone.",
    photo: IDEA_PHOTOS.cctv,
    proof: [["video", "Cameras and recorder supplied"], ["check", "Site survey first"], ["mobile-screen-button", "View on your phone"], ["shield-halved", "Warranty handled by us"]],
    coverTitle: "What's included",
    cover: [
      ["Site survey", "We walk the site, mark where each camera goes and what it will see."],
      ["Equipment", "Cameras, recorder, storage and power, chosen for the site."],
      ["Cabling and fitting", "Cables run and cameras mounted, aimed and tested."],
      ["Phone viewing", "Set up on the phones you choose, with your own passwords."],
      ["Handover", "How to play back, save a clip and add or remove a viewer."],
    ],
    steps: [
      ["Tell us about the site", "Shop, office or home, how many places you want covered, and where it is."],
      ["We survey it", "So the quotation is for your building and not a guess. The visit is charged, and we tell you the fee first."],
      ["You approve the quotation", "Equipment and installation listed separately."],
      ["We install and hand over", "Every camera tested with you before we leave."],
    ],
    adviceTitle: "Before you choose cameras",
    advice: [
      ["Cover the entrances and the till first", "A few well-placed cameras are more useful than many that only see ceilings and backs of heads."],
      ["Decide how long to keep footage", "More days or sharper pictures need a bigger disk. This changes the price more than people expect."],
      ["Plan for power cuts", "Cameras stop when power does. Ask us to add a UPS for the recorder and router."],
      ["Tell people they're being recorded", "Put up a clear sign and limit who can see the footage. Kenya's Data Protection Act covers pictures of people."],
    ],
    faqs: [
      { q: "How much does CCTV installation cost?", a: "It depends on the number of cameras, how far the cables run and how long you keep footage, so we quote after seeing the site. The site visit is charged, and we tell you the fee before we come.", href: "/guides/cctv-installation-cost-nairobi" },
      { q: "Is the site survey free?", a: SITE_VISITS_CHARGED },
      { q: "Can I watch the cameras when I'm away?", a: "Yes, on your phone, as long as the site has internet. Recording continues on site without it." },
      { q: "Can you work on cameras we already have?", a: "Often, yes. Tell us the make and how many, and we'll check them during the survey." },
      { q: "Do you cover several branches?", a: "Yes. Put the number of sites in the form and we'll plan them together." },
    ],
    form: { kind: "it_service", choice: "CCTV installation", placeholder: "For example: 6 cameras for a two-storey office, with remote viewing on phones.", cta: "Ask for a survey" },
    visitNote: SITE_VISITS_CHARGED,
    second: { href: "/c/cctv-security", label: "See CCTV equipment" },
    department: { slug: "cctv-security", title: "CCTV equipment we supply" },
  },
  {
    slug: "network-wifi-installation",
    id: "network",
    name: "Networks and Wi-Fi",
    metaTitle: "Office network and Wi-Fi installation in Nairobi",
    description: "Structured cabling, switches and office Wi-Fi installed in Nairobi, tested at every desk and documented. TP-Link and UniFi supplied. Ask Deed for a quotation.",
    h1: "Wi-Fi that reaches every desk",
    sub: "Cabling, switches and access points planned for your building, tested where people sit and written down so the next person can follow it.",
    photo: IDEA_PHOTOS.network,
    proof: [["network-wired", "Cabling and switches"], ["laptop", "Wi-Fi planned for the space"], ["check", "Tested at every desk"], ["shield-halved", "Warranty handled by us"]],
    coverTitle: "What we do",
    cover: [
      ["Structured cabling", "Network points where you need them, labelled at both ends."],
      ["Switches and cabinets", "Tidy, ventilated and with room to grow."],
      ["Office Wi-Fi", "Access points placed for coverage, under one network name as you move around."],
      ["Separate guest Wi-Fi", "Visitors get online without reaching your files."],
      ["Documentation", "A list of points, equipment and settings, which stays with you."],
    ],
    steps: [
      ["Show us the space", "A floor plan if you have one, how many people, and where it's slow today."],
      ["We check the site", "Walls, distances and where the internet comes in. The visit is charged, and we tell you the fee first."],
      ["You approve the quotation", "Equipment and labour listed separately."],
      ["We install, test and document", "You get the passwords and the plan."],
    ],
    adviceTitle: "Why office Wi-Fi is often slow",
    advice: [
      ["One router is doing everything", "The box from your internet provider is meant for a home. It struggles with a whole office and thick walls."],
      ["Access points are in the wrong place", "Adding more in the same corner doesn't help. Coverage comes from placement."],
      ["Everything is on Wi-Fi", "Desktops, printers and cameras that never move are better on a cable. That leaves the Wi-Fi for laptops and phones."],
      ["Sometimes it's the internet line", "We check that first, so you don't pay for equipment you don't need."],
    ],
    faqs: [
      { q: "How much does an office network cost?", a: "It depends on the number of points and access points, the distances and the building. We quote after checking the site." },
      { q: "Is the site visit free?", a: SITE_VISITS_CHARGED },
      { q: "Do you provide the internet connection?", a: "No, that comes from your internet provider. We install and look after everything from their box onwards." },
      { q: "Can you work outside office hours?", a: "Tell us when suits you and we'll confirm it on the quotation." },
      { q: "Which brands do you install?", a: "We supply TP-Link and Ubiquiti UniFi. Tell us if you already have something else." },
    ],
    form: { kind: "it_service", choice: "Network and Wi-Fi setup", placeholder: "For example: 30 people on two floors, 24 cable points and Wi-Fi in the boardroom.", cta: "Ask for a quotation" },
    visitNote: SITE_VISITS_CHARGED,
    second: { href: "/c/networking", label: "See networking equipment" },
    department: { slug: "networking", title: "Networking equipment we supply" },
  },
  {
    slug: "device-setup",
    id: "devices",
    name: "Device setup",
    metaTitle: "Laptop setup and deployment for offices in Nairobi",
    description: "New laptops and desktops set up for your team before they arrive: accounts, email, software, security and old files moved over. Ask Deed for a quotation.",
    h1: "Laptops ready to work on day one",
    sub: "We set up each machine with your accounts, email, software and security before it reaches your team, so nobody spends their first morning installing things.",
    photo: DEPARTMENT_PHOTOS.laptops!,
    proof: [["laptop", "Same setup on every machine"], ["shield-halved", "Security in place"], ["check", "Listed by serial number"], ["box-open", "Delivered ready to use"]],
    coverTitle: "What we set up",
    cover: [
      ["Windows and updates", "A clean, licensed install with the current updates."],
      ["Accounts and email", "Each person's sign-in and mailbox, ready to open."],
      ["Your software", "Office, browsers, printers and the programs your team uses."],
      ["Security", "Antivirus, disk encryption where the machine supports it, and no shared passwords."],
      ["Files from the old machine", "Moved over, then the old machine wiped if you ask us to."],
      ["A record of each machine", "Model, serial number and what was installed, for your own files."],
    ],
    steps: [
      ["Send us the list", "How many machines, what goes on them and when your team needs them."],
      ["We prepare one first", "You check it, so any change is made once and not twenty times."],
      ["We set up the rest", "All the same way, with each serial number recorded."],
      ["We deliver or you collect", "Ready to switch on and sign in."],
    ],
    adviceTitle: "Make the next rollout easier",
    advice: [
      ["Keep to one or two models", "The same chargers, spares and setup for everyone."],
      ["Give people their own sign-in", "Shared passwords are the first thing to go wrong when someone leaves."],
      ["Decide where files live", "If they're on a shared drive or in the cloud, a lost laptop doesn't take the work with it."],
    ],
    faqs: [
      { q: "Can you set up laptops we bought elsewhere?", a: "Yes. Tell us the models and how many." },
      { q: "Do we need to buy licences separately?", a: "We check what you have first and quote only for what's missing.", href: "/services/software-licences" },
      { q: "What happens to our old machines?", a: "We can move the files over and wipe them. If they still work, ask us for a trade-in offer.", href: "/trade-in" },
    ],
    form: { kind: "it_service", choice: "Device setup and deployment", placeholder: "For example: 15 new laptops with Microsoft 365, our accounting program and two printers, needed by the 20th.", cta: "Ask for a quotation" },
    second: { href: "/bulk-laptops", label: "Need the laptops too?" },
  },
  {
    slug: "office-repairs",
    id: "repairs",
    name: "Repairs for offices",
    metaTitle: "Laptop and computer repairs for offices in Nairobi",
    description: "Repairs for a whole office: collection, a diagnosis report with photos, a written quotation before any work, and a 3-month repair warranty. Ask Deed for a quotation.",
    h1: "Repairs for the whole office",
    sub: "Send us one laptop or twenty. Each gets its own diagnosis and a price you approve before we start, and you follow them all in one place.",
    photo: NEED_PHOTOS.performance,
    proof: [["screwdriver-wrench", "Our own workshop"], ["check", "You approve the price first"], ["shield-halved", "3-month repair warranty"], ["clock", "Tracked from start to finish"]],
    coverTitle: "How we handle a batch",
    cover: [
      ["Collection and return", "Arranged with you, so your staff aren't carrying laptops across town. We confirm any charge before we come."],
      ["A report for each machine", "What's wrong, with photos."],
      ["A written price for each", "Approve some and leave others. Nothing starts without your yes."],
      ["Checked before it goes back", "Tested again after the repair."],
      ["Repaired or not worth it", "If a repair costs more than the machine is worth, we say so."],
    ],
    steps: [
      ["Tell us what's broken", "How many machines and what each one is doing."],
      ["We diagnose", "And send a report and price for each."],
      ["You approve", "Machine by machine, or all together."],
      ["We repair and return", "Each with a 3-month warranty on the repair."],
    ],
    adviceTitle: "Repair or replace?",
    advice: [
      ["Usually worth repairing", "Batteries, keyboards, screens, chargers, slow disks and memory on a machine that's otherwise fine."],
      ["Often not worth it", "Motherboard faults on an older laptop, or several faults at once."],
      ["Back up first if it still switches on", "A fault can get worse. Copy important files before you send it, and tell us if you can't."],
    ],
    faqs: [
      { q: "How much does a repair cost?", a: "Common repairs and their starting prices are on our repairs page. The exact price comes after diagnosis, in writing.", href: "/repairs" },
      { q: "Will our data be safe?", a: "Tell us which machines hold sensitive files. We only open what the repair needs. Back up first where you can." },
      { q: "Can you repair machines under warranty?", a: "If you bought them from Deed, we handle the warranty claim. For others, the maker's service centre usually has to do it." },
      { q: "I have just one laptop of my own. Can you fix it?", a: "Yes. Book it on the repairs page instead.", href: "/repairs" },
    ],
    form: { kind: "it_service", choice: "Repairs for an office", placeholder: "For example: 6 HP laptops, two don't switch on, three need batteries, one has a broken screen.", cta: "Ask for a collection" },
    visitNote: "We confirm any collection charge before we come.",
    second: { href: "/repairs/track", label: "Track a repair" },
  },
  {
    slug: "software-licences",
    id: "software",
    name: "Licensed software",
    metaTitle: "Microsoft 365, Windows and Office licences in Kenya",
    description: "Genuine Microsoft 365, Windows, Office and antivirus licences for businesses in Kenya, bought, installed and explained by Deed, with an eTIMS tax invoice.",
    h1: "Genuine licences, properly installed",
    sub: "Microsoft 365, Windows, Office and antivirus for a small team or a whole organisation, with help choosing the one you need and no more.",
    photo: DEPARTMENT_PHOTOS.software!,
    proof: [["check", "Genuine licences"], ["shield-halved", "eTIMS tax invoice"], ["laptop", "Installed for you"], ["headset", "Help choosing"]],
    coverTitle: "What we help with",
    cover: [
      ["Microsoft 365", "Email on your own domain, Office apps and shared files, for each person."],
      ["Windows", "Licences for machines that need them, and upgrades from older versions."],
      ["Office", "A one-time purchase for a single PC, if a subscription doesn't suit you."],
      ["Antivirus", "For one device or many."],
      ["Moving to Microsoft 365", "Mailboxes and files moved across, planned with you."],
    ],
    steps: [
      ["Tell us what you use today", "How many people and devices, and which programs."],
      ["We recommend", "What you need, what you already have and what you can skip."],
      ["You approve the quotation", "With yearly or monthly costs shown clearly."],
      ["We install and activate", "And record what you own and when it renews."],
    ],
    adviceTitle: "Which one do you need?",
    advice: [
      ["Microsoft 365", "Best when people need email on your domain, work on more than one device or share files. You pay per person for as long as you use it."],
      ["Office bought once", "Best for one PC that needs Word and Excel and nothing else. It doesn't move to the next version."],
      ["Still on Windows 10?", "Microsoft ended free support in October 2025. Ask us which of your machines can move to Windows 11."],
      ["Be careful with very cheap keys", "A key that costs a fraction of the normal price can stop working later, with nobody to call."],
    ],
    faqs: [
      { q: "How do I know a licence is genuine?", a: "It activates with the maker, and you get a tax invoice for it from Deed. Keep both." },
      { q: "Can a software licence be returned?", a: "Our return rules for software are in the help centre. Ask us before you buy if you aren't sure which one you need.", href: "/help#returns" },
      { q: "Can you move our email to Microsoft 365?", a: "Yes. Tell us how many mailboxes and where they are now, and we'll quote for the move." },
    ],
    form: { kind: "business", choice: "Software licences", placeholder: "For example: Microsoft 365 for 12 people with email on our own domain.", cta: "Ask for a quotation" },
    second: { href: "/c/software", label: "See software we sell" },
    department: { slug: "software", title: "Software you can buy today" },
  },
  {
    slug: "it-disposal",
    id: "disposal",
    name: "IT equipment disposal",
    metaTitle: "IT equipment disposal in Nairobi: wiped, reused or recycled",
    description: "Clear out old laptops, desktops, servers and printers in Nairobi. Listed by serial number, wiped, then bought back, reused or recycled. Ask Deed for a quotation.",
    h1: "Old IT equipment, cleared out properly",
    sub: "We list it, wipe it, buy back what still has value and see that the rest is recycled, so old machines stop filling a storeroom and your data doesn't leave with them.",
    photo: DEPARTMENT_PHOTOS["desktops-monitors"]!,
    proof: [["check", "Listed by serial number"], ["shield-halved", "Data wiped"], ["wallet", "Paid for what has value"], ["recycle", "The rest recycled"]],
    coverTitle: "What we do with your old equipment",
    cover: [
      ["Collect it", "From your office, by arrangement. We confirm any charge before we come."],
      ["List it", "Type, model and serial number, so you can take it off your own register."],
      ["Wipe it", "Every drive is wiped before a machine is reused. A drive that can't be wiped is destroyed."],
      ["Buy back what works", "We value each machine and make you an offer for the lot."],
      ["Reuse it", "Good machines are repaired, tested and used again, which beats recycling them."],
      ["Recycle the rest", "Equipment past repair goes to an e-waste handler licensed by NEMA, not to a dumpsite."],
    ],
    steps: [
      ["Send us a list or photos", "Roughly how many laptops, desktops, screens and printers, and whether they switch on."],
      ["We value it", "You get an offer for what we'd buy and the cost, if any, of clearing the rest."],
      ["We collect and list it", "You sign for what leaves the building, and so do we."],
      ["We wipe, then reuse or recycle", "And give you a written list of what happened to each item."],
    ],
    adviceTitle: "Before you let old machines go",
    advice: [
      ["Deleting files isn't wiping", "Files you delete, and even a quick format, can often be recovered. The whole drive has to be overwritten or destroyed."],
      ["Customer and staff records are your responsibility", "Kenya's Data Protection Act still applies to what's on a computer you're giving away."],
      ["Check who takes your e-waste", "Handling and transporting waste in Kenya needs a NEMA licence. Ask to see it, whoever you use."],
      ["Don't wait too long", "A three-year-old laptop in a cupboard loses value every month."],
      ["Public bodies have their own rules", "Government offices must follow the procurement law on disposing of assets. Tell us what paperwork you need."],
    ],
    faqs: [
      { q: "Do you pay for old computers?", a: "Yes, if they still have value. We make one offer for the lot. Very old or broken equipment may have none, and clearing it may cost something. You see both figures before you decide." },
      { q: "What proof do we get that our data is gone?", a: "A written list of each machine with its serial number, whether the drive was wiped or destroyed, and the date." },
      { q: "What do you take?", a: "Laptops, desktops, screens, servers, printers, network equipment, UPS units and cables. Ask us about anything else." },
      { q: "Is there a smallest amount?", a: "We collect from offices by arrangement. For one or two laptops, a trade-in at the shop is quicker.", href: "/trade-in" },
      { q: "Can we swap old laptops for newer ones?", a: "Yes. We can take the value of the old ones off a quotation for the new ones.", href: "/bulk-laptops" },
    ],
    form: { kind: "it_service", choice: "IT equipment disposal", placeholder: "For example: 25 old laptops, 10 desktops and 4 printers in Upper Hill. About half still switch on.", cta: "Ask for an offer" },
    visitNote: "We confirm any collection charge before we come.",
    second: { href: "/trade-in", label: "Just one laptop? Trade it in" },
  },
];

export const servicePage = (slug: string): ServicePage | undefined => SERVICE_PAGES.find((s) => s.slug === slug);
