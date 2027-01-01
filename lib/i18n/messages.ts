import "server-only";

import { cookies, headers } from "next/headers";

import { asLang, type Lang, LANG_COOKIE } from "./config";

/**
 * Messages that server actions send back (checkout errors, sign-in, cart).
 * The business code keeps one English source of truth; the shopper sees it
 * in their language. Unknown messages fall back to English.
 * TODO(content): native-speaker review along with sw.ts.
 */
const SW: Record<string, string> = {
  // promo codes (lib/promo.ts, and the ERP's checks)
  "Enter the code as written, letters and numbers only.": "Weka msimbo kama ulivyoandikwa, herufi na namba tu.",
  "We can't check codes right now. Try again in a moment.": "Hatuwezi kukagua misimbo sasa hivi. Jaribu tena baada ya muda mfupi.",
  "That promo code can't be used. Remove it from your cart to continue.": "Msimbo huo wa ofa hauwezi kutumika. Uondoe kwenye kikapu chako ili kuendelea.",
  "We don't recognise that code.": "Hatuutambui msimbo huo.",
  "That code is not valid.": "Msimbo huo si sahihi.",
  "That code is not on yet.": "Msimbo huo bado haujaanza kutumika.",
  "That code has ended.": "Muda wa msimbo huo umeisha.",
  "That code has been used up.": "Msimbo huo umeshatumika wote.",
  "You have already used that code.": "Tayari umeshatumia msimbo huo.",
  "Your cart is below the minimum spend for that code.": "Kikapu chako kiko chini ya kiwango cha chini cha ununuzi kwa msimbo huo.",
  "That code does not apply to anything in your cart.": "Msimbo huo hauhusu bidhaa yoyote kwenye kikapu chako.",
  // checkout validation (lib/orders)
  "This number's Deed account is locked for its owner's safety. Sign in with its passkey or confirmed email, or visit a Deed shop with your ID.": "Akaunti ya Deed ya namba hii imefungwa kwa usalama wa mwenyewe. Ingia kwa passkey yake au barua pepe iliyothibitishwa, au tembelea duka la Deed na kitambulisho chako.",
  "This number's Deed account hasn't been used for a long time, so we need to check it's yours. Sign in with the number instead, or visit a Deed shop with your ID.": "Akaunti ya Deed ya namba hii haijatumika kwa muda mrefu, kwa hivyo tunahitaji kuhakikisha ni yako. Ingia kwa namba hiyo badala yake, au tembelea duka la Deed na kitambulisho chako.",
  "This number's Deed account is protected by a passkey or a confirmed email. Sign in with the number and confirm it's you there, or visit a Deed shop with your ID.": "Akaunti ya Deed ya namba hii inalindwa na passkey au barua pepe iliyothibitishwa. Ingia kwa namba hiyo na uthibitishe ni wewe hapo, au tembelea duka la Deed na kitambulisho chako.",
  "This number already has its own Deed account with orders or saved details. Sign in with the number instead, or visit a Deed shop with your ID and we'll combine them.": "Namba hii tayari ina akaunti yake ya Deed yenye oda au maelezo yaliyohifadhiwa. Ingia kwa namba hiyo badala yake, au tembelea duka la Deed na kitambulisho chako tuziunganishe.",
  "Choose your delivery area.": "Chagua eneo la kuletewa.",
  "We no longer deliver to that area online. Choose another, or collect instead.": "Hatuleti tena eneo hilo mtandaoni. Chagua jingine, au uchukue mwenyewe.",
  "We can't load delivery areas right now. Collect instead, or try again shortly.": "Hatuwezi kupakia maeneo ya kuletewa sasa hivi. Chukua mwenyewe, au jaribu tena baadaye.",
  "Enter your Kenyan mobile number, like 0712 345 678.": "Weka namba yako ya simu ya Kenya, kama 0712 345 678.",
  "Add a phone number to your account first.": "Kwanza ongeza namba ya simu kwenye akaunti yako.",
  "Add a phone number to your account to pay by M-Pesa.": "Ongeza namba ya simu kwenye akaunti yako ili ulipe kwa M-Pesa.",
  "Add a phone number to your account (Sign-in and security) so Support can reach you.": "Ongeza namba ya simu kwenye akaunti yako (Kuingia na usalama) ili Huduma kwa Wateja wakufikie.",
  "Enter the company name for the invoice.": "Weka jina la kampuni kwa ajili ya ankara.",
  "Choose a county.": "Chagua kaunti.",
  "That email address doesn't look right.": "Barua pepe hiyo haionekani sawa.",
  "A KRA PIN looks like P051234567X.": "KRA PIN huonekana hivi: P051234567X.",
  "Choose where you'll collect.": "Chagua utakapochukulia.",
  "Enter the M-Pesa number that will pay, like 0712 345 678.": "Weka namba ya M-Pesa itakayolipa, kama 0712 345 678.",
  "You're signed in to Deed Business. Order for your organisation there, or sign in to your personal account to buy for yourself.": "Umeingia kwenye Deed Business. Agiza kwa ajili ya shirika lako huko, au ingia kwenye akaunti yako binafsi kununua kwa ajili yako.",
  "Enter a Kenyan mobile number for the rider.": "Weka namba ya simu ya Kenya kwa ajili ya mpelekaji.",
  "Who should the rider ask for?": "Mpelekaji amuulizie nani?",
  "Enter the street or building.": "Weka barabara au jengo.",
  "Enter the town or estate.": "Weka mji au mtaa.",
  "Something in your cart is no longer available. Remove it to continue.": "Kuna bidhaa kwenye kikapu chako ambayo haipatikani tena. Iondoe ili kuendelea.",
  "We can't reach our order system right now, so we can't take payment safely. Your cart is saved and nothing has been charged.":
    "Hatuwezi kufikia mfumo wetu wa oda kwa sasa, kwa hiyo hatuwezi kupokea malipo kwa usalama. Kikapu chako kimehifadhiwa na hujatozwa chochote.",
  "You already have 3 payments waiting. Finish or let one expire first.": "Tayari una malipo 3 yanayosubiri. Maliza moja au acha moja liishe muda kwanza.",
  "Your cart is empty.": "Kikapu chako kiko tupu.",
  // profile (A3.11)
  "You can keep up to 5 addresses. Remove one to add another.": "Unaweza kuweka anwani hadi 5. Ondoa moja ili kuongeza nyingine.",
  "Tick the box to confirm you want to delete your account.": "Weka alama kwenye kisanduku kuthibitisha unataka kufuta akaunti yako.",
  "That item has just sold or is no longer available.": "Bidhaa hiyo imeuzwa sasa hivi au haipatikani tena.",
  "Something in your cart has just sold or is no longer available.": "Kuna bidhaa kwenye kikapu chako ambayo imeuzwa sasa hivi au haipatikani tena.",
  // payments
  "Sign in again to continue.": "Ingia tena ili kuendelea.",
  "The card page isn't available right now. Try M-Pesa, or try again in a minute.": "Ukurasa wa kadi haupatikani kwa sasa. Jaribu M-Pesa, au jaribu tena baada ya dakika moja.",
  "The hold has ended. Start again from your cart.": "Muda wa kukuwekea umeisha. Anza tena kutoka kwenye kikapu.",
  "This order can't be paid any more.": "Oda hii haiwezi kulipwa tena.",
  "Enter your name, as it should appear on the receipt.": "Andika jina lako, kama linavyopaswa kuonekana kwenye risiti.",
  "Enter the name on their ID.": "Andika jina lililo kwenye kitambulisho chake.",
  "Enter their Kenyan mobile number, like 0712 345 678.": "Andika namba yake ya simu ya Kenya, mfano 0712 345 678.",
  "Sign in with email or Google to pay by card or financing.": "Ingia kwa barua pepe au Google ili ulipe kwa kadi au mkopo.",
  "There's already a payment waiting on this number. Finish it on the phone, or wait a few minutes.": "Tayari kuna malipo yanayosubiri kwenye namba hii. Yamalize kwenye simu, au subiri dakika chache.",
  "Card payments aren't available yet. Pay by M-Pesa instead.": "Malipo kwa kadi hayapatikani bado. Lipa kwa M-Pesa badala yake.",
  "Financing isn't available yet. Pay by M-Pesa or card instead.": "Mkopo haupatikani bado. Lipa kwa M-Pesa au kadi badala yake.",
  "Pay later isn't available for this order any more. Pay by M-Pesa or card instead.": "Lipa baadaye haipatikani tena kwa oda hii. Lipa kwa M-Pesa au kadi badala yake.",
  "This order is paid through your pay-later partner. Pay the deposit from your account's pay-later page.": "Oda hii inalipwa kupitia mshirika wako wa kulipa baadaye. Lipa amana kutoka ukurasa wa Lipa baadaye kwenye akaunti yako.",
  "We can't find that application on your account.": "Hatulipati ombi hilo kwenye akaunti yako.",
  "This order isn't waiting for a deposit.": "Oda hii haisubiri amana.",
  "The deposit can be paid once the partner has approved the application.": "Amana inaweza kulipwa mshirika akishaidhinisha ombi.",
  "We can't send the M-Pesa prompt right now. Try again in a minute.": "Hatuwezi kutuma ombi la M-Pesa sasa hivi. Jaribu tena baada ya dakika moja.",
  "We've already sent it again. Use the paybill number, or wait for the prompt.": "Tumeshalituma tena. Tumia namba ya paybill, au subiri ombi lifike.",
  // cart (lib/cart)
  "Choose one option per upgrade.": "Chagua chaguo moja kwa kila nyongeza.",
  "Partner items are confirmed with you before payment. Ask us on WhatsApp for now.": "Bidhaa za mshirika huthibitishwa nawe kabla ya malipo. Kwa sasa tuulize kwa WhatsApp.",
  "That item is no longer available.": "Bidhaa hiyo haipatikani tena.",
  "That item is no longer on the store.": "Bidhaa hiyo haipo tena dukani.",
  // account: verify, saved, messages
  "That doesn't match an order on this account. Check your SMS receipts, or visit a Deed shop with your ID.": "Hiyo hailingani na oda yoyote kwenye akaunti hii. Angalia risiti zako za SMS, au tembelea duka la Deed ukiwa na kitambulisho chako.",
  "Save the item first.": "Hifadhi bidhaa kwanza.",
  "Enter an amount in KES.": "Weka kiasi kwa KES.",
  "Alert removed.": "Arifa imeondolewa.",
  "No warranty": "Hakuna dhamana",
  "Saved.": "Imehifadhiwa.",
  // reviews
  "Choose 1 to 5 stars.": "Chagua nyota 1 hadi 5.",
  "Add a short title.": "Ongeza kichwa kifupi.",
  "Leave out links and phone numbers.": "Usiweke viungo wala namba za simu.",
  "We can't find that purchase on your account.": "Hatuoni ununuzi huo kwenye akaunti yako.",
  "You can review this once you have it.": "Utaweza kutoa maoni ukishaipokea.",
  "This item was returned, so it can't be reviewed.": "Bidhaa hii ilirudishwa, kwa hiyo haiwezi kupewa maoni.",
  "You've already reviewed this.": "Tayari umetoa maoni kuhusu hii.",
  // exchanges
  "You can exchange it once you have it.": "Utaweza kuibadilisha ukishaipokea.",
  "This item was returned.": "Bidhaa hii ilirudishwa.",
  "There's already a return or exchange for this item.": "Tayari kuna ombi la kurudisha au kubadilisha bidhaa hii.",
  "Confirm it's unmarked and complete, with its charger and box.": "Thibitisha kuwa haina alama na imekamilika, pamoja na chaja na boksi lake.",
  "We can't find that device on your account.": "Hatuoni kifaa hicho kwenye akaunti yako.",
  "This order isn't linked to our system yet. Visit the shop and we'll exchange it there.": "Oda hii bado haijaunganishwa na mfumo wetu. Tembelea duka tutaibadilisha huko.",
  "That item isn't available for an exchange any more. Choose another.": "Bidhaa hiyo haipatikani tena kwa kubadilisha. Chagua nyingine.",
  // returns
  "Already being returned.": "Tayari inarudishwa.",
  "We can't find that order on your account.": "Hatuoni oda hiyo kwenye akaunti yako.",
  "This order can't be returned online. Contact us and we'll help.": "Oda hii haiwezi kurudishwa mtandaoni. Wasiliana nasi tutakusaidia.",
  "Choose what you're returning.": "Chagua unachorudisha.",
  "Tell us what's wrong.": "Tuambie tatizo ni nini.",
  "Choose what you'd like.": "Chagua unachotaka.",
  "Add the photos again, please.": "Tafadhali ongeza picha tena.",
  "Add at least one photo of the fault.": "Ongeza angalau picha moja ya hitilafu.",
  "We can't reach our after-sales system right now. Nothing was sent; try again in a few minutes.": "Hatuwezi kufikia mfumo wetu wa huduma baada ya mauzo kwa sasa. Hakuna kilichotumwa; jaribu tena baada ya dakika chache.",
  "We can't reach our after-sales system right now. Try again shortly.": "Hatuwezi kufikia mfumo wetu wa huduma baada ya mauzo kwa sasa. Jaribu tena baada ya muda mfupi.",
  "You can ask for a return once you have it.": "Utaweza kuomba kurudisha ukishaipokea.",
  "The 7-day return window has passed. Faults are covered by the warranty instead.": "Muda wa siku 7 wa kurudisha umepita. Hitilafu zinashughulikiwa na dhamana badala yake.",
  "The 30-day return window has passed. Faults are covered by the warranty instead.": "Muda wa siku 30 wa kurudisha umepita. Hitilafu zinashughulikiwa na dhamana badala yake.",
  "Licences can be returned only unused and unactivated.": "Leseni zinaweza kurudishwa tu zikiwa hazijatumika wala kuamilishwa.",
  // Lipa Pole Pole
  "Please read and accept the plan terms.": "Tafadhali soma na ukubali masharti ya mpango.",
  "We can't reach our system right now. Nothing has been charged; try again shortly.": "Hatuwezi kufikia mfumo wetu kwa sasa. Hujatozwa chochote; jaribu tena baada ya muda mfupi.",
  "The payment page isn't available right now. Nothing has been charged; try again shortly.": "Ukurasa wa malipo haupatikani kwa sasa. Hujatozwa chochote; jaribu tena baada ya muda mfupi.",
  "We couldn't send the prompt. Try again shortly.": "Hatukuweza kutuma ombi la malipo. Jaribu tena baada ya muda mfupi.",
  "You're saving toward a specification at today's price. If the price falls while you save, your target falls with it.": "Unaweka akiba kwa ajili ya vipimo fulani kwa bei ya leo. Bei ikishuka unapoweka akiba, lengo lako linashuka pia.",
  "If the price rises, you choose: top up the difference, choose another item for the amount saved, or cancel and get your savings back.": "Bei ikipanda, unachagua: ongeza tofauti, chagua bidhaa nyingine kwa kiasi ulichoweka, au sitisha upate akiba yako.",
  "No interest and no credit check. Top up any amount from KES 500, any day, by M-Pesa or card.": "Hakuna riba wala ukaguzi wa mkopo. Ongeza kiasi chochote kuanzia KES 500, siku yoyote, kwa M-Pesa au kadi.",
  "Your savings are held by Deed as a refundable deposit. We allocate a unit when the plan is paid in full and send your collection code by SMS.": "Akiba yako inashikiliwa na Deed kama amana inayorejesheka. Tunakutengea kifaa mpango ukilipwa wote na kukutumia namba ya kuchukua kwa SMS.",
  // ERP notes shown to the customer (sample ERP wording; the real ERP's own text falls back to English)
  "Inspected: works well; a deeper scratch on the lid than described.": "Imekaguliwa: inafanya kazi vizuri; kuna mkwaruzo mkubwa zaidi kwenye kifuniko kuliko ulivyoeleza.",
  "Store credit added to your account.": "Salio la duka limeongezwa kwenye akaunti yako.",
  "Paid to your M-Pesa.": "Imelipwa kwenye M-Pesa yako.",
  "The laptop has marks from use, so it can't be exchanged. You can return it for repair under warranty.": "Laptop ina alama za matumizi, kwa hiyo haiwezi kubadilishwa. Unaweza kuirudisha kwa matengenezo chini ya dhamana.",
  // order timeline notes
  "Order created; items held while you pay": "Oda imeundwa; bidhaa zimewekwa ukilipa",
  "The hold ended without payment; items were released": "Muda wa kuwekewa uliisha bila malipo; bidhaa zimeachiliwa",
  "Approved. Bring it to your collection point, or we collect it.": "Imeidhinishwa. Ilete kwenye kituo chako cha kuchukua, au tutaichukua.",
  "Finance approved the refund": "Fedha wameidhinisha marejesho",
  "Received and checked": "Imepokelewa na kukaguliwa",
  "Reservation cancelled. Nothing was charged.": "Uwekaji umesitishwa. Hujatozwa chochote.",
  "Reserved. We're checking with our partner.": "Imewekwa. Tunathibitisha na mshirika wetu.",
  // trade-in
  "Tell us about the device first.": "Tuambie kuhusu kifaa kwanza.",
  "Add 2 to 4 photos: the screen, the lid and the keyboard.": "Ongeza picha 2 hadi 4: skrini, kifuniko na kibodi.",
  // quote requests (lib/leads)
  "Choose what you need help with.": "Chagua unachohitaji msaada nacho.",
  "Tell us who to ask for.": "Tuambie tumuulizie nani.",
  "Enter a Kenyan mobile number, like 0712 345 678 or +254 712 345 678.": "Weka namba ya simu ya Kenya, kama 0712 345 678 au +254 712 345 678.",
  "Enter your organisation's name.": "Weka jina la shirika lako.",
  "Tell us a little more so we can quote accurately.": "Tuambie zaidi kidogo ili tukupe bei sahihi.",
  "Enter a whole number.": "Weka namba kamili.",
  "Choose a date.": "Chagua tarehe.",
  "Choose today or a later date.": "Chagua leo au tarehe ya baadaye.",
  // partner items (lib/vendor-orders)
  "This item isn't available from a partner.": "Bidhaa hii haipatikani kutoka kwa mshirika.",
  "This item is unavailable to order right now. We'll show it again when our partner's price is approved.": "Bidhaa hii haiwezi kuagizwa kwa sasa. Tutaionyesha tena bei ya mshirika wetu ikiidhinishwa.",
  "We can't reach our order system right now. Nothing was reserved or charged; try again shortly.": "Hatuwezi kufikia mfumo wetu wa oda kwa sasa. Hakuna kilichowekwa wala kutozwa; jaribu tena baada ya muda mfupi.",
  "This order isn't waiting for payment.": "Oda hii haisubiri malipo.",
  "The confirmed price has expired. Reserve again for a fresh price.": "Bei iliyothibitishwa imeisha muda. Weka tena upate bei mpya.",
  "We can't reach our order system right now. Nothing has been charged.": "Hatuwezi kufikia mfumo wetu wa oda kwa sasa. Hujatozwa chochote.",
  // agent payment links (customer side)
  "This link isn't valid.": "Kiungo hiki si sahihi.",
  "This link has expired. Ask the agent to send a new one.": "Kiungo hiki kimeisha muda. Muombe wakala akutumie kipya.",
  // support tickets
  "Choose what it's about.": "Chagua inahusu nini.",
  "Add a short subject.": "Ongeza kichwa kifupi.",
  "Tell us a little more (at least 10 characters).": "Tuambie zaidi kidogo (angalau herufi 10).",
  "You've sent several requests today. We'll answer those first; for anything urgent, call us.": "Umetuma maombi kadhaa leo. Tutayajibu hayo kwanza; kwa jambo la dharura, tupigie simu.",
  "We can't reach our support system right now. Nothing was sent; try again in a few minutes, or call us.": "Hatuwezi kufikia mfumo wetu wa msaada kwa sasa. Hakuna kilichotumwa; jaribu tena baada ya dakika chache, au utupigie simu.",
  "Write your reply first.": "Andika jibu lako kwanza.",
  "We can't find that request on your account.": "Hatuoni ombi hilo kwenye akaunti yako.",
  "This request is closed. Start a new one if you still need help.": "Ombi hili limefungwa. Anza jipya ikiwa bado unahitaji msaada.",
  "Confirm a past order first, so we know this account is yours.": "Thibitisha oda ya zamani kwanza, ili tujue akaunti hii ni yako.",
  // agent application (A5.1)
  "Enter the shop's name.": "Weka jina la duka.",
  "Say where the shop is: road, area and town.": "Sema duka liko wapi: barabara, eneo na mji.",
  "Enter your opening hours, e.g. Mon–Sat 8:00–20:00.": "Weka saa za kufungua, mf. Jumatatu–Jumamosi 8:00–20:00.",
  "Choose the kind of shop.": "Chagua aina ya duka.",
  "Enter your full name, as on your ID.": "Weka jina lako kamili, kama lilivyo kwenye kitambulisho.",
  "Enter your national ID number (digits only).": "Weka namba ya kitambulisho chako cha taifa (tarakimu tu).",
  "Please read and accept the agent agreement.": "Tafadhali soma na ukubali makubaliano ya wakala.",
  "Add a photo of the shopfront.": "Ongeza picha ya mbele ya duka.",
  "Add the front of your ID.": "Ongeza upande wa mbele wa kitambulisho chako.",
  "Add the back of your ID.": "Ongeza upande wa nyuma wa kitambulisho chako.",
  "Add your KRA PIN certificate.": "Ongeza cheti chako cha KRA PIN.",
  "Add your business permit.": "Ongeza kibali chako cha biashara.",
  "Enter the M-Pesa number for payouts, like 0712 345 678.": "Weka namba ya M-Pesa ya kupokea malipo, kama 0712 345 678.",
  "Confirm the payout number with the code we send it.": "Thibitisha namba ya malipo kwa namba ya siri tunayoitumia.",
  "Enter your KRA PIN as on the certificate, like A012345678Z.": "Weka KRA PIN yako kama ilivyo kwenye cheti, kama A012345678Z.",
  "This is the same file as another document. Add a photo of the right document.": "Hii ni faili ileile ya hati nyingine. Ongeza picha ya hati sahihi.",
  "This ID number is already on another application. If it's yours, contact us and we'll sort it out.": "Namba hii ya kitambulisho tayari iko kwenye maombi mengine. Ikiwa ni yako, wasiliana nasi tutalitatua.",
  "We couldn't send your application. Check the details and try again.": "Hatukuweza kutuma maombi yako. Angalia maelezo na ujaribu tena.",
  "That file is too small to read. Take a clearer, closer photo.": "Faili hiyo ni ndogo mno kusomeka. Piga picha iliyo wazi zaidi na karibu.",
  "We can't reach our system right now. Nothing was sent; try again in a few minutes.": "Hatuwezi kufikia mfumo wetu kwa sasa. Hakuna kilichotumwa; jaribu tena baada ya dakika chache.",
  // photo uploads
  "Sign in to add photos.": "Ingia ili kuongeza picha.",
  "No photo received.": "Hatukupokea picha.",
  "Photos must be JPEG, PNG or WebP.": "Picha ziwe JPEG, PNG au WebP.",
  "That photo is too large.": "Picha hiyo ni kubwa mno.",
  "Too many photos today.": "Picha nyingi mno leo.",
  "That file isn't a photo.": "Faili hilo si picha.",
  "Documents must be a photo (JPEG, PNG or WebP) or a PDF.": "Hati ziwe picha (JPEG, PNG au WebP) au PDF.",
  // sign-in
  "Enter a Kenyan mobile number, like 0712 345 678.": "Weka namba ya simu ya Kenya, kama 0712 345 678.",
  "Tell us your name, as it should appear on receipts.": "Tuambie jina lako, kama linavyopaswa kuonekana kwenye risiti.",
  "That code has expired. Ask for a new one.": "Namba hiyo ya siri imeisha muda. Omba mpya.",
  "Too many wrong tries. Ask for a new code.": "Umekosea mara nyingi sana. Omba namba mpya.",
};

/** Patterns with numbers in them. */
const SW_PATTERNS: [RegExp, (...m: string[]) => string][] = [
  // warranty cover (lib/warranty coverLabel)
  [/^Deed renewed · (\d+) months?$/, (_, n) => `Deed, iliyopimwa upya · miezi ${n}`],
  [/^Deed · (\d+) months?$/, (_, n) => `Deed · miezi ${n}`],
  [/^Manufacturer · (\d+) months?$/, (_, n) => `Mtengenezaji · miezi ${n}`],
  [/^Partner · (\d+) months?$/, (_, n) => `Mshirika · miezi ${n}`],
  [/^Grade ([A-C])$/, (_, g) => `Daraja ${g}`],
  [/^Collected at (.+)$/, (_, p) => `Imechukuliwa ${p}`],
  [/^You've already applied \(([^)]+)\)\. We'll be in touch\.$/, (_, n) => `Tayari umeomba (${n}). Tutawasiliana nawe.`],
  [/^At (.+)\. We've sent your code by SMS\.$/, (_, p) => `Iko ${p}. Tumekutumia namba yako kwa SMS.`],
  [/^Return (\S+) requested$/, (_, n) => `Ombi la kurudisha ${n} limetumwa`],
  [/^Return (\S+): refunded to M-Pesa$/, (_, n) => `Urudishaji ${n}: pesa zimerejeshwa kwa M-Pesa`],
  [/^Return (\S+): refunded to your card(.*)$/, (_, n, c) => `Urudishaji ${n}: pesa zimerejeshwa kwenye kadi yako${c}`],
  [/^Keep the title under (\d+) characters\.$/, (_, n) => `Kichwa kisizidi herufi ${n}.`],
  [/^Tell other buyers a little more \(at least (\d+) characters\)\.$/, (_, n) => `Waambie wanunuzi wengine zaidi kidogo (angalau herufi ${n}).`],
  [/^Keep it under (\d+) characters\.$/, (_, n) => `Isizidi herufi ${n}.`],
  [/^Exchanges are within (\d+) days of receiving it\. For a fault, use your warranty\.$/, (_, n) => `Kubadilisha ni ndani ya siku ${n} tangu uipokee. Kwa hitilafu, tumia dhamana yako.`],
  [/^You can save up to (\d+) items\.$/, (_, n) => `Unaweza kuhifadhi hadi bidhaa ${n}.`],
  [/^It's already KES ([\d,]+)\. Choose an amount below that\.$/, (_, p) => `Tayari ni KES ${p}. Chagua kiasi kilicho chini ya hapo.`],
  [/^We'll text you when it's KES ([\d,]+) or less\.$/, (_, p) => `Tutakutumia SMS ikifika KES ${p} au chini.`],
  [/^Contributions start at KES ([\d,]+)\.$/, (_, p) => `Michango inaanzia KES ${p}.`],
  [/^Top-ups start at KES ([\d,]+)\.$/, (_, p) => `Nyongeza zinaanzia KES ${p}.`],
  [/^The price has changed since you added this\. The new total is KES ([\d,]+)\. Check it and pay again\.$/, (_, p) => `Bei imebadilika tangu uiweke. Jumla mpya ni KES ${p}. Iangalie kisha ulipe tena.`],
  [/^That code isn't right\. (\d+) tr(?:y|ies) left\.$/, (_, n) => `Namba hiyo si sahihi. Umebaki na majaribio ${n}.`],
  [/^Too many codes for this number\. Try again in (\d+) minutes\.$/, (_, n) => `Namba nyingi sana zimetumwa kwa simu hii. Jaribu tena baada ya dakika ${n}.`],
];

export function translateMessage(msg: string | undefined, lang: Lang): string | undefined {
  if (!msg || lang === "en") return msg;
  if (SW[msg]) return SW[msg];
  for (const [re, f] of SW_PATTERNS) {
    const m = msg.match(re);
    if (m) return f(...m);
  }
  return msg;
}

/** The shopper's language inside a server action: the page they came from, else their saved choice. */
export async function actionLang(): Promise<Lang> {
  const referer = (await headers()).get("referer");
  if (referer) {
    try {
      const path = new URL(referer).pathname;
      if (path === "/sw" || path.startsWith("/sw/")) return "sw";
    } catch {
      /* ignore */
    }
  }
  return asLang((await cookies()).get(LANG_COOKIE)?.value);
}

/** Translates every value of an errors object (field → message). */
export function translateErrors<T extends Record<string, string | undefined>>(errors: T, lang: Lang): T {
  if (lang === "en") return errors;
  return Object.fromEntries(Object.entries(errors).map(([k, v]) => [k, translateMessage(v, lang)])) as T;
}

/**
 * A server action's result in the shopper's language: every top-level string
 * and any `errors` object of field messages. IDs, numbers and anything not in
 * the table pass through unchanged.
 */
export async function localize<R>(r: R): Promise<R> {
  if (!r || typeof r !== "object") return r;
  const lang = await actionLang();
  if (lang === "en") return r;
  const out: Record<string, unknown> = { ...(r as Record<string, unknown>) };
  for (const [k, v] of Object.entries(out)) {
    if (typeof v === "string") out[k] = translateMessage(v, lang);
    else if (k === "errors" && v && typeof v === "object") out[k] = translateErrors(v as Record<string, string | undefined>, lang);
  }
  return out as R;
}
