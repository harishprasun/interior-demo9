# -*- coding: utf-8 -*-
"""Legal page text. Generic templates for an Indian interior design business.
They are a starting point, not legal advice; the README says to have them reviewed."""
TITLES = {
  "privacy-policy": "Privacy Policy",
  "terms-and-conditions": "Terms & Conditions",
  "cookie-policy": "Cookie Policy",
  "disclaimer": "Disclaimer",
  "refund-and-return-policy": "Refund & Return Policy",
}
N = '<span data-b="name">Nivasa Interiors</span>'
E = '<a href="#" data-b-href="mailto"><span data-b="email">studio@nivasa-interiors.example</span></a>'
PH = '<a href="#" data-b-href="tel"><span data-b="phone">+91 98765 43210</span></a>'
A = '<span data-b="addressFull">Placeholder Street, Anna Nagar, Chennai, Tamil Nadu 600040</span>'

DOCS = {
"privacy-policy": [
 ("h2","Who we are"),
 ("p",f"This website is operated by {N}, {A}. This policy explains what personal information we collect, why we collect it and how we protect it, in line with the Information Technology Act, 2000 and the Digital Personal Data Protection Act, 2023."),
 ("h2","Information we collect"),
 ("ul",["Details you share when you contact us: name, phone number, location, preferred visit date and your message.","Details you share during a project: site address, floor plans, photographs and preferences.","Basic technical data your browser sends, such as device type and pages visited, if analytics are enabled."]),
 ("h2","How we use it"),
 ("ul",["To reply to your enquiry and arrange a site visit.","To prepare designs, quotations and project schedules.","To meet legal, tax and accounting obligations.","We do not sell your personal information."]),
 ("h2","WhatsApp and third-party services"),
 ("p","Our enquiry form opens WhatsApp with your message ready to send. Messages sent on WhatsApp are handled under WhatsApp's own privacy policy. Maps are provided by Google Maps, and embedded videos by YouTube or Vimeo, each under their own policies."),
 ("h2","Storage and security"),
 ("p","We keep enquiry and project information only as long as needed for the purposes above or as required by law, and we take reasonable security measures to protect it."),
 ("h2","Your rights"),
 ("p",f"You may ask to access, correct or delete your personal information, or withdraw consent, by writing to {E}. We will respond within a reasonable time."),
 ("h2","Grievance officer"),
 ("p",f"For any privacy concern, contact our grievance officer at {E} or {PH}."),
 ("h2","Changes"),
 ("p","We may update this policy. The latest version will always be on this page."),
],
"terms-and-conditions": [
 ("h2","Using this website"),
 ("p",f"By using this website you agree to these terms. The website is operated by {N}. Content is provided for general information about our services."),
 ("h2","Quotations and projects"),
 ("ul",["Prices shown on this website are indicative and are not an offer.","A project starts only after a written quotation is accepted and the agreed advance is paid.","Scope, materials, timelines and payment stages are as listed in the signed quotation or agreement.","Changes requested after design approval may affect cost and timelines and will be confirmed in writing."]),
 ("h2","Site conditions"),
 ("p","Timelines depend on site access, building approvals, civil readiness and availability of power and water. We will inform you promptly of any delay outside our control."),
 ("h2","Intellectual property"),
 ("p",f"Designs, drawings, photographs and text on this website belong to {N} or are used under licence. They may not be copied, downloaded, reproduced or used to train software without written permission."),
 ("h2","Limitation of liability"),
 ("p","We are not liable for indirect or consequential losses arising from use of this website. Our liability for any project is limited as set out in the project agreement."),
 ("h2","Governing law"),
 ("p",'These terms are governed by the laws of India. Courts at <span data-b="city">Chennai</span>, Tamil Nadu have jurisdiction.'),
],
"cookie-policy": [
 ("h2","What we store"),
 ("p","This website does not use advertising or tracking cookies by default. It uses your browser's local storage only for essential functions:"),
 ("ul",["Remembering that you have seen the cookie notice.","Remembering which demo or customer website you opened, for the current visit.","Saving unpublished edits in the admin dashboard, on the editor's own device."]),
 ("h2","Third-party content"),
 ("p","Embedded Google Maps, YouTube or Vimeo content may set their own cookies when they load. Please refer to their policies."),
 ("h2","Managing storage"),
 ("p","You can clear cookies and site data at any time from your browser settings. The website will still work."),
],
"disclaimer": [
 ("h2","General information"),
 ("p",f"Information on this website is provided by {N} in good faith for general guidance. We try to keep it accurate and current but make no warranty about its completeness."),
 ("h2","Images and visuals"),
 ("p","Photographs and 3D visuals are for illustration. Actual colours, textures and finishes may vary with lighting, material batches and site conditions. Some images are licensed stock photography used to illustrate a style."),
 ("h2","Pricing"),
 ("p","Prices shown are indicative starting points and are not a quotation. Final prices are confirmed only in a written quotation."),
 ("h2","External links"),
 ("p","Links to other websites are provided for convenience. We are not responsible for their content."),
],
"refund-and-return-policy": [
 ("h2","Custom-made work"),
 ("p","Most of our products, such as modular kitchens, wardrobes and furniture, are made to measure for your site. Once production starts, orders cannot be cancelled or returned."),
 ("h2","Cancellation before production"),
 ("ul",["If you cancel after accepting a quotation but before production starts, design and site-visit charges already incurred may be deducted from the advance.","The remaining amount will be refunded within 15 working days to the original payment method."]),
 ("h2","Defects and replacements"),
 ("p","If any item is delivered damaged or with a manufacturing defect, tell us within 7 days of installation. We will repair or replace the affected part as per the warranty terms in your agreement."),
 ("h2","Bought-out items"),
 ("p","Appliances, lights, fittings and décor bought through us follow the manufacturer's warranty and return terms."),
 ("h2","How to raise a request"),
 ("p",f"Email {E} or call {PH} with your project name and photographs of the issue."),
],
}

def body(lid):
    out, n = [], 0
    for kind, val in DOCS[lid]:
        if kind == "ul":
            out.append("<ul>" + "".join(f'<li data-k="{lid}.b{n}.{j}">{x}</li>' for j, x in enumerate(val)) + "</ul>")
        else:
            out.append(f'<{kind} data-k="{lid}.b{n}">{val}</{kind}>')
        n += 1
    out.append(f'<p class="note" data-k="{lid}.note">These policies are a general template. Please have them reviewed for your business before relying on them.</p>')
    return "".join(out)
