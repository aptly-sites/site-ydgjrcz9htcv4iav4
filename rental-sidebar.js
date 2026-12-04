const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const amount = value => typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null;
const dollars = value => value === null ? 'Confirm with leasing' : new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(value/100);
const safeUrl = value => { try { const url = new URL(value); return url.protocol === 'https:' ? url.href : ''; } catch { return ''; } };
export function sidebarData(listing, context) {
  const config = context?.applicationConfig || {};
  const rent = amount(listing.marketRent?.amount), deposit = amount(listing.deposit?.amount);
  const application = amount(config.combinedAppFeesValue ?? config.applicationFeeValue);
  const holding = amount(config.holdingFeeValue);
  return { rent, deposit, application, holding, total: rent === null || deposit === null || application === null ? null : rent + deposit + application + (holding || 0), tour: safeUrl(listing.virtualTourUrl || context?.virtualTourUrl || listing.videoUrl), apply: safeUrl(listing.aptlyScreening?.link), requirements: config.applicationRequirements || '' };
}
export function renderSidebar(listing, context) {
  const data = sidebarData(listing,context);
  return `<div class="sticky-card rental-cost-panel"><div class="cost-panel-top"><strong>${dollars(data.rent)}</strong><button type="button" data-share aria-label="Share this rental"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M12 16V3m-4 4 4-4 4 4M7 10H5v11h14V10h-2"/></svg></button></div><p>Monthly base rent, plus fees</p><h2>Estimated monthly cost</h2><strong class="cost-panel-month">${dollars(data.rent)} / month <small>before unpriced charges</small></strong><dl class="cost-panel-lines"><div><dt>Base rent</dt><dd>${dollars(data.rent)}</dd></div></dl><h2>One-time move-in costs</h2><dl class="cost-panel-lines"><div><dt>Move-in deposit</dt><dd>${dollars(data.deposit)}</dd></div><div><dt>Application fee <small>per applicant</small></dt><dd>${dollars(data.application)}</dd></div>${data.holding ? `<div><dt>Holding fee</dt><dd>${dollars(data.holding)}</dd></div>` : ''}<div class="cost-panel-total"><dt>Estimated move-in costs</dt><dd>${dollars(data.total)}</dd></div></dl><p class="cost-panel-note">Estimate includes the first month, deposit, and published one-time charges for one applicant. Resident benefit package, pet charges, and other unpriced charges are excluded. Final charges are confirmed upon approval.</p><div class="cost-panel-actions">${data.tour ? `<a class="outline-button" href="${escape(data.tour)}" target="_blank" rel="noopener">Virtual Tour</a>` : ''}<button type="button" class="outline-button" data-requirements>Rental Requirements</button><a id="tourSide" class="gold-button" href="#tour-times">Schedule Tour</a><a id="applySide" class="gold-button" href="${escape(data.apply || 'https://portal.getaptly.com/search/yDgjRcz9hTcv4iav4/')}" target="_blank" rel="noopener">Apply Now</a></div><p class="cost-panel-contact"><button type="button" data-contact>Contact us</button> or call <a href="tel:2547775577">254.777.5577</a></p><p class="cost-panel-status" role="status"></p></div>`;
}
export function mountSidebar(listing, context) {
  const host = document.querySelector('#rentalSidebar');
  if (!host) return;
  host.innerHTML = renderSidebar(listing,context);
  const openDialog = (title, contents, origin) => {
    const dialog=document.createElement('dialog');dialog.className='rental-inquiry-dialog';dialog.setAttribute('aria-labelledby','rental-inquiry-title');
    dialog.innerHTML=`<div class="inquiry-heading"><h2 id="rental-inquiry-title">${title}</h2><button type="button" aria-label="Close dialog" data-close>×</button></div>${contents}`;
    document.body.append(dialog);dialog.querySelector('[data-close]').onclick=()=>dialog.close();dialog.addEventListener('close',()=>{dialog.remove();origin.focus();});dialog.showModal();return dialog;
  };
  host.querySelector('[data-requirements]').onclick = event => {
    openDialog('Rental requirements', `<div class="rental-requirements-copy">
      <p><em>Each partner in a married or unmarried couple and each emancipated minor must complete their own application. Each applicant must be 18 years of age or older.</em></p>
      <p><em>Required: Personally view the inside of the property prior to submitting an application.</em></p>
      <p>J R Grace Realty, LLC. is committed to equal housing and we fully comply with the Federal Fair Housing Act (FFHA). We do not discriminate against persons because of race, color, religion, sex, handicap, familial status, national origin, or age. We also comply with all state and local fair housing laws.</p>
      <p>We encourage everyone to apply online, but if you are unable to do so, please contact us at <a href="tel:2547775577">254-777-5577</a> to request a paper application. Each occupant over the age of 18 must complete an application and pay the <strong>$65.00</strong> application fee.</p>
      <p>Approval is based on SEVEN factors:</p>
      <ol>
        <li>Verification of Provided Identification</li>
        <li>Credit History Review and Verification</li>
        <li>Review and Verification of Rental History</li>
        <li>Review and Verification of Income for Each Applicant (Total of 3x the rent)</li>
        <li>Review and Verification of Employment History</li>
        <li>Criminal Background and Terrorist Database Search</li>
        <li>Review of Animal Applications</li>
      </ol>
      <p>For any special circumstances or considerations please email <a href="mailto:hello@jrgrace.com">hello@jrgrace.com</a> or call <a href="tel:2547775577">254-777-5577</a></p>
    </div>`, event.currentTarget);
  };
  host.querySelector('[data-share]').onclick=async()=>{
    const url=location.href.split('#')[0],status=host.querySelector('[role="status"]');
    try { if(navigator.share) await navigator.share({title:document.title,url}); else {await navigator.clipboard.writeText(url);status.textContent='Listing link copied.';} } catch(error){if(error.name!=='AbortError')status.textContent='Copy this page’s address to share the listing.';}
  };
  host.querySelector('[data-contact]').onclick=event=>{
    const dialog=openDialog('Contact us',`<p>Ask about <strong>${escape(listing.address?.address || listing.name)}</strong>.</p><form class="renter-inquiry-form"><label>Full name<input name="name" autocomplete="name" required maxlength="120"></label><label>Email<input name="email" type="email" autocomplete="email" required maxlength="180"></label><label>Phone <span>(optional)</span><input name="phone" type="tel" autocomplete="tel" maxlength="40"></label><label>Message<textarea name="message" required maxlength="2000" rows="4"></textarea></label><label class="inquiry-honeypot" aria-hidden="true">Company website<input name="website" tabindex="-1" autocomplete="off"></label><p class="inquiry-privacy">Your information will be sent to J R Grace Realty to respond to this inquiry. <a href="/privacy-policy" target="_blank" rel="noopener">Privacy policy</a></p><button type="submit" class="gold-button">Send inquiry</button><p role="status" aria-live="polite"></p></form>`,event.currentTarget);
    const form=dialog.querySelector('form'),status=form.querySelector('[role="status"]'),submit=form.querySelector('[type="submit"]');
    submit.disabled=true;submit.textContent='Checking availability…';
    fetch('/api/renter-lead').then(async response=>{const result=await response.json();if(!response.ok||!result.ready)throw new Error();submit.disabled=false;submit.textContent='Send inquiry';}).catch(()=>{submit.textContent='Form temporarily unavailable';status.innerHTML='Please call <a href="tel:2547775577">254-777-5577</a> or email <a href="mailto:hello@jrgrace.com">hello@jrgrace.com</a> so our leasing team can help.';});
    form.addEventListener('submit',async event=>{event.preventDefault();if(submit.disabled)return;submit.disabled=true;submit.textContent='Sending…';status.textContent='';
      try {const fields=Object.fromEntries(new FormData(form));const response=await fetch('/api/renter-lead',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...fields,listingId:listing._id})});const result=await response.json();if(!response.ok)throw new Error(result.message);form.reset();status.textContent=result.message;submit.textContent='Inquiry sent';}
      catch(error){status.textContent=error.message || 'We couldn’t send your inquiry. Please call 254-777-5577.';submit.disabled=false;submit.textContent='Send inquiry';}
    });
  };
}
