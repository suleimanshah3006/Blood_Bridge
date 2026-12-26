// DRAFT. Have someone who knows the law check this, and put a real contact address here.
const CONTACT = "ADD-CONTACT-EMAIL";

export function legal(main, page) {
  main.innerHTML = page === "privacy" ? `
    <h1>Privacy</h1>
    <p>We store what you enter: your account email, name, phone, blood group, area, date of birth, weight, donation history, requests, posts and alert settings.</p>
    <p>Medical staff see the details needed to check donors and requests. A patient and a donor see each other's contact only after the donor accepts.</p>
    <p>Private messages are stored so both people can read them. They are not end-to-end encrypted.</p>
    <p>Volunteers can enter details for a person who agrees to it. Admins can see reported posts and a log of changes.</p>
    <p>Data is stored with Supabase and the site is hosted by Vercel. Phone alerts pass through your phone or browser maker.</p>
    <p>You can delete your account in Settings. A log of who changed what, without your details, is kept.</p>
    <p>Contact: ${CONTACT}</p>` : `
    <h1>Terms</h1>
    <p>You must be 18 or older. Give true information.</p>
    <p>Blood Bridge connects people. It does not give medical advice or promise that blood will be found. In an emergency, contact a hospital.</p>
    <p>Selling blood is not allowed. The patient pays only the donor's transport cost.</p>
    <p>We may remove false requests, harmful posts and accounts that misuse the app.</p>
    <p>Contact: ${CONTACT}</p>`;
}
