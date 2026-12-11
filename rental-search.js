const API = 'https://app.getaptly.com/api/portal/listings/yDgjRcz9hTcv4iav4';
const APTLY_SEARCH = 'https://portal.getaptly.com/search/yDgjRcz9hTcv4iav4/';
let listings = [], map, mapPromise, markers=[], mapInfoWindow, overviewZoom=10, resetControl, visibleForMap=[];
const compared = new Set();
const $ = s => document.querySelector(s);
const money = cents => new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:0}).format((cents||0)/100);
const esc = value => String(value ?? '').replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const street = p => p.address?.address || p.address?.streetName || p.marketingName || p.name;
const slug = value => String(value||'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/&/g,' and ').replace(/[’']/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,120);
const rentalUrl = p => `/rentals/${slug(p.address?.city||'central-texas')}-${slug(p.address?.stateCode||p.address?.state||'tx')}/${slug(street(p))||'rental-home'}/${encodeURIComponent(p._id)}`;
// Action URLs are resolved exclusively from the Aptly feed record. Direct links
// win when Aptly provides them; the tour fallback is the canonical Aptly route
// composed from the record's company and listing identifiers.
const firstFeedUrl = (...values) => values.find(v => typeof v === 'string' && /^https:\/\//.test(v));
const applyUrl = p => firstFeedUrl(p.aptlyScreening?.link,p.links?.apply,p.applyUrl) || APTLY_SEARCH;
const tourUrl = p => firstFeedUrl(p.aptlyShowings?.link,p.aptlyShowings?.url,p.links?.tour,p.tourUrl) || (p.aptlyShowings?.active&&p.companyId&&p._id ? `https://portal.getaptly.com/search/${encodeURIComponent(p.companyId)}/${encodeURIComponent(p._id)}` : APTLY_SEARCH);

function photoDots(index,count){
  const visible=Math.min(5,count), start=Math.max(0,Math.min(index-2,count-visible));
  return Array.from({length:visible},(_,i)=>{const absolute=start+i,edge=(count>visible&&((i===0&&start>0)||(i===visible-1&&start+visible<count)))?' edge':'';return `<i class="${absolute===index?'active':''}${edge}" aria-hidden="true"></i>`}).join('');
}
function photoStatus(index,count){return `<span class="photo-dots">${photoDots(index,count)}</span><span class="photo-number"><b>${index+1}</b>/${count}</span>`}
function mapPreview(p){
  const imgs=photos(p),count=imgs.length||1,img=imgs[0]||'assets/areas.jpg';
  return `<article class="map-property-preview" data-id="${esc(p._id)}" data-photo="0"><div class="map-preview-media"><img src="${esc(img)}" alt="${esc(street(p))}, photo 1 of ${count}"><span class="map-preview-badge">AVAILABLE NOW</span>${count>1?'<button class="map-photo-arrow map-photo-prev" aria-label="Previous property photo">‹</button><button class="map-photo-arrow map-photo-next" aria-label="Next property photo">›</button>':''}<span class="map-photo-status" aria-label="Photo 1 of ${count}">${photoStatus(0,count)}</span></div><div class="map-preview-body"><div class="map-preview-price">${money(p.marketRent?.amount)}<small>/mo</small></div><div class="map-preview-facts"><b>${esc(p.beds??'—')}</b> bd <b>${esc(p.baths??'—')}</b> ba <b>${p.totalArea?Number(p.totalArea).toLocaleString():'—'}</b> sq ft</div><h3>${esc(street(p))}</h3><p>${esc(p.address?.city)}, ${esc(p.address?.stateCode)} ${esc(p.address?.postalCode)}</p><div class="map-preview-actions"><a href="${esc(tourUrl(p))}" target="_blank" rel="noopener">SELF TOUR</a><a class="apply" href="${esc(applyUrl(p))}" target="_blank" rel="noopener">APPLY</a><a class="details" href="${esc(rentalUrl(p))}">VIEW DETAILS <span>→</span></a></div></div></article>`;
}

function card(p){
  const img=p.marketingFiles?.[0]||p.photo?.[0]||'assets/areas.jpg';
  const count=p.marketingFiles?.length||p.photo?.length||1;
  return `<article class="property-card${compared.has(p._id)?' comparing':''}" data-id="${esc(p._id)}" data-photo="0"><div class="media"><img loading="lazy" src="${esc(img)}" alt="${esc(street(p))}, photo 1 of ${count}"><span class="badge">AVAILABLE NOW</span>${count>1?'<button class="photo-arrow photo-prev" aria-label="Previous property photo">‹</button><button class="photo-arrow photo-next" aria-label="Next property photo">›</button>':''}<span class="photo-count" aria-label="Photo 1 of ${count}">${photoStatus(0,count)}</span><div class="hover-tools"><button class="share-button">↗<span>SHARE</span></button><button class="compare-button">${compared.has(p._id)?'✓':'＋'}<span>${compared.has(p._id)?'ADDED':'COMPARE'}</span></button></div></div><div class="card-body"><div class="price">${money(p.marketRent?.amount)}<small>/mo</small></div><div class="facts"><span>${esc(p.beds??'—')} bd</span><span>${esc(p.baths??'—')} ba</span><span>${p.totalArea?Number(p.totalArea).toLocaleString():'—'} sq ft</span></div><h3>${esc(street(p))}</h3><div class="address">${esc(p.address?.city)}, ${esc(p.address?.stateCode)} ${esc(p.address?.postalCode)}</div><div class="actions"><a href="${esc(tourUrl(p))}" target="_blank" rel="noopener">Self tour</a><a class="apply" href="${esc(applyUrl(p))}" target="_blank" rel="noopener">Apply</a><a class="details-button" href="${esc(rentalUrl(p))}">View details →</a></div></div></article>`;
}

function filtered(){
  const q=$('#query').value.trim().toLowerCase(), bed=Number($('#beds').value||0), type=$('#type').value;
  const [min,max]=($('#rent').value||'0-999999').split('-').map(Number);
  return listings.filter(p=>{const rent=(p.marketRent?.amount||0)/100;const hay=[p.name,p.marketingName,p.address?.address,p.address?.city,p.address?.postalCode].join(' ').toLowerCase();return(!q||hay.includes(q))&&(!bed||p.beds>=bed)&&(!type||p.rentalCategory===type)&&(rent>=min&&rent<=max)});
}

function render(){
  const data=filtered();
  $('#listingGrid').innerHTML=data.length?data.map(card).join(''):'<div class="empty"><h3>No homes match those filters.</h3><p>Try broadening your search.</p></div>';
  $('#status').hidden=true;
  document.querySelector('.results-split')?.classList.remove('loading');
  renderMap(data);
}

async function initMap(){
  if(map)return map;
  if(mapPromise)return mapPromise;
  mapPromise=(async()=>{
    const {Map,InfoWindow}=await window.jrGoogleMapsLibraries();
    map=new Map($('#map'),{center:{lat:31.55,lng:-97.15},zoom:11,mapId:'DEMO_MAP_ID',scrollwheel:false,streetViewControl:false,mapTypeControl:false});
    mapInfoWindow=new InfoWindow({maxWidth:370});
    resetControl=document.createElement('button');
    resetControl.type='button';resetControl.className='jr-map-reset';resetControl.textContent='↙ SHOW ALL HOMES';resetControl.title='Zoom out to all available homes';resetControl.addEventListener('click',fitAllHomes);
    map.controls[google.maps.ControlPosition.TOP_LEFT].push(resetControl);
    map.addListener('zoom_changed',()=>resetControl.classList.toggle('visible',map.getZoom()>overviewZoom));
    return map;
  })();
  return mapPromise;
}
async function renderMap(data){
  visibleForMap=data;
  try{
    const {AdvancedMarkerElement}=await window.jrGoogleMapsLibraries();
    await initMap();
    markers.forEach(marker=>marker.map=null);markers=[];mapInfoWindow.close();
    const bounds=new google.maps.LatLngBounds();let valid=0;
    data.forEach(p=>{const gp=p.address?.geopoint;if(!gp||gp.length<2)return;const position={lat:Number(gp[1]),lng:Number(gp[0])};if(!Number.isFinite(position.lat)||!Number.isFinite(position.lng))return;const marker=new AdvancedMarkerElement({map,position,title:`${street(p)}, ${money(p.marketRent?.amount)} per month`,content:window.jrMapMarkerContent('jr-map-price-pin',money(p.marketRent?.amount).replace('.00',''),`${street(p)}, ${money(p.marketRent?.amount)} per month`)});marker.addListener('click',()=>{mapInfoWindow.setContent(mapPreview(p));mapInfoWindow.open({map,anchor:marker})});markers.push(marker);if(position.lat>=30&&position.lat<=32.5&&position.lng>=-99&&position.lng<=-96){bounds.extend(position);valid++}});
    if(valid){map.fitBounds(bounds,45);google.maps.event.addListenerOnce(map,'idle',()=>{if(map.getZoom()>12)map.setZoom(12);overviewZoom=map.getZoom()})}else{map.setCenter({lat:31.55,lng:-97.15});map.setZoom(10);overviewZoom=10}
  }catch(error){$('#map').innerHTML='<p class="jr-map-unavailable">The map is temporarily unavailable. All current homes remain listed beside it.</p>';console.error(error)}
}
function fitAllHomes(){resetControl?.classList.remove('visible');if(!map)return;const bounds=new google.maps.LatLngBounds();let valid=0;visibleForMap.forEach(p=>{const g=p.address?.geopoint;if(g&&g[1]>=30&&g[1]<=32.5&&g[0]>=-99&&g[0]<=-96){bounds.extend({lat:Number(g[1]),lng:Number(g[0])});valid++}});if(valid){map.fitBounds(bounds,45);google.maps.event.addListenerOnce(map,'idle',()=>{if(map.getZoom()>12)map.setZoom(12);overviewZoom=map.getZoom()})}else{map.setCenter({lat:31.55,lng:-97.15});map.setZoom(10)}}
function showDetails(id){const p=listings.find(x=>x._id===id);if(!p)return;const img=p.marketingFiles?.[0]||p.photo?.[0]||'assets/areas.jpg';$('#detailContent').innerHTML=`<img class="detail-photo" src="${esc(img)}" alt="${esc(street(p))}"><div class="detail-copy"><p class="eyebrow blue">AVAILABLE NOW</p><h2>${esc(street(p))}</h2><p><b>${money(p.marketRent?.amount)}/mo · ${esc(p.beds)} bd · ${esc(p.baths)} ba · ${p.totalArea?Number(p.totalArea).toLocaleString():'—'} sq ft</b></p><p>${esc(p.marketingDescription||'Contact J R Grace Realty for more information about this home.')}</p><a class="primary" href="${esc(applyUrl(p))}" target="_blank" rel="noopener">Apply through Aptly</a></div>`;$('#details').showModal()}

async function load(){try{const response=await fetch(`${API}?_fresh=${Date.now()}`, { cache: "no-store" });if(!response.ok)throw new Error(`Feed returned ${response.status}`);const json=await response.json();listings=(json.data||[]).filter(p=>p.publishedForRent!==false);$('#heroCount').textContent=listings.length;const types=[...new Set(listings.map(p=>p.rentalCategory).filter(Boolean))].sort();$('#type').insertAdjacentHTML('beforeend',types.map(t=>`<option value="${esc(t)}">${esc(t)}</option>`).join(''));render()}catch(error){document.querySelector('.results-split')?.classList.remove('loading');$('#status').classList.add('error-state');$('#status').innerHTML=`<div class="error"><h3>Current listings are temporarily unavailable.</h3><p><a href="${APTLY_SEARCH}">Open the JR Grace Aptly search</a></p></div>`;console.error(error)}}
document.querySelectorAll('#query,#rent,#beds,#type').forEach(el=>el.addEventListener(el.tagName==='INPUT'?'input':'change',render));
$('#clear').addEventListener('click',()=>{$('#query').value='';$('#rent').value='';$('#beds').value='';$('#type').value='';render()});
$('#filtersToggle').addEventListener('click',()=>{const isOpen=$('#advancedFilters').classList.toggle('open');$('#filtersToggle').setAttribute('aria-expanded',String(isOpen));$('#filtersToggle span').textContent=isOpen?'−':'＋'});
function photos(p){return p.marketingFiles?.length?p.marketingFiles:(p.photo||[])}
function updateCompare(){const items=[...compared].map(id=>listings.find(p=>p._id===id)).filter(Boolean);$('#compareTray').hidden=!items.length;$('#compareCount').textContent=items.length;$('#compareNames').textContent=items.map(street).join(' · ')}
function toggleCompare(id){if(compared.has(id))compared.delete(id);else if(compared.size<3)compared.add(id);updateCompare();render()}
function compareRow(label,value){return `<div class="compare-row"><span>${esc(label)}</span><b>${esc(value??'Contact leasing')}</b></div>`}
async function renderComparisonMap(p,index){
  const point=p.address?.geopoint,element=document.querySelector(`#compare-map-${index}`);if(!element||!point||point.length<2)return;
  try{const{Map,AdvancedMarkerElement}=await window.jrGoogleMapsLibraries();const position={lat:Number(point[1]),lng:Number(point[0])};const comparisonMap=new Map(element,{center:position,zoom:13,mapId:'DEMO_MAP_ID',scrollwheel:false,streetViewControl:false,mapTypeControl:false,fullscreenControl:false});new AdvancedMarkerElement({map:comparisonMap,position,title:street(p),content:window.jrMapMarkerContent('jr-map-home-pin','★',street(p))})}catch(error){element.innerHTML='<p class="jr-map-unavailable">Map unavailable</p>';console.error(error)}
}
function showComparison(){const items=[...compared].map(id=>listings.find(p=>p._id===id)).filter(Boolean);if(!items.length)return;$('#compareContent').innerHTML=`<div class="compare-heading"><p class="eyebrow blue">SIDE BY SIDE</p><h2>Compare homes</h2></div><div class="comparison-grid">${items.map((p,i)=>{const imgs=photos(p),addr=`${p.address?.city}, ${p.address?.stateCode}, ${p.address?.postalCode}`;return `<article class="compare-property" data-id="${esc(p._id)}" data-photo="0"><div class="compare-media"><img src="${esc(imgs[0]||'assets/areas.jpg')}" alt="${esc(street(p))}"><span class="compare-badge">● AVAILABLE NOW</span>${imgs.length>1?'<button class="cmp-arrow cmp-prev">‹</button><button class="cmp-arrow cmp-next">›</button>':''}<span class="cmp-count"><b>1</b> / ${imgs.length||1}</span></div><div class="compare-intro"><h3>${esc(street(p))}</h3><p>${esc(addr)}</p><div class="compare-actions"><a href="${esc(tourUrl(p))}" target="_blank" rel="noopener">SELF TOUR</a><button class="cmp-share">SHARE</button><a href="${esc(rentalUrl(p))}">VIEW DETAILS</a></div></div><div class="gold-rule"></div><div class="compare-specs">${compareRow('Monthly rent',money(p.marketRent?.amount))}${compareRow('Bedrooms',p.beds)}${compareRow('Bathrooms',p.baths)}${compareRow('Square feet',p.totalArea?Number(p.totalArea).toLocaleString():'—')}${compareRow('Availability','Available now')}${compareRow('Lease term','Contact leasing')}${compareRow('Pets',p.petsAllowed?'Allowed; restrictions may apply':'Contact leasing')}${compareRow('Security deposit',money(p.deposit?.amount))}${compareRow('Application fee','Contact leasing')}${compareRow('Laundry',p.laundryType||'Contact leasing')}${compareRow('Parking',p.parkingType||'Contact leasing')}</div><div class="compare-section"><h4>AMENITIES</h4><p>${esc(p.buildingType||p.rentalCategory||'Contact JR Grace Realty for amenity details.')}</p></div><div class="compare-section compare-location"><h4>LOCATION</h4><p>${esc(p.address?.formattedAddress||p.address?.standardAddress||addr)}</p><div class="compare-map" id="compare-map-${i}"></div></div></article>`}).join('')}</div>`;$('#compareDialog').showModal();items.forEach((p,i)=>renderComparisonMap(p,i))}
$('#listingGrid').addEventListener('click',async e=>{const card=e.target.closest('.property-card');if(!card)return;const p=listings.find(x=>x._id===card.dataset.id);if(!p)return;if(e.target.closest('.photo-arrow')){e.preventDefault();const arr=photos(p);let n=Number(card.dataset.photo||0)+(e.target.closest('.photo-next')?1:-1);n=(n+arr.length)%arr.length;card.dataset.photo=n;const image=card.querySelector('.media img'),status=card.querySelector('.photo-count');image.src=arr[n];image.alt=`${street(p)}, photo ${n+1} of ${arr.length}`;status.innerHTML=photoStatus(n,arr.length);status.setAttribute('aria-label',`Photo ${n+1} of ${arr.length}`);return}if(e.target.closest('.compare-button')){e.preventDefault();toggleCompare(p._id);return}const share=e.target.closest('.share-button');if(share){e.preventDefault();const url=new URL(rentalUrl(p),location.origin).href;try{if(navigator.share)await navigator.share({title:street(p),text:`${street(p)} — ${money(p.marketRent?.amount)}/mo`,url});else{await navigator.clipboard.writeText(url);share.querySelector('span').textContent='COPIED';setTimeout(()=>share.querySelector('span').textContent='SHARE',1400)}}catch{}}});
$('#map').addEventListener('click',e=>{const arrow=e.target.closest('.map-photo-arrow');if(!arrow)return;e.preventDefault();e.stopPropagation();const preview=arrow.closest('.map-property-preview'),p=listings.find(x=>x._id===preview?.dataset.id);if(!p)return;const imgs=photos(p);let n=Number(preview.dataset.photo||0)+(arrow.classList.contains('map-photo-next')?1:-1);n=(n+imgs.length)%imgs.length;preview.dataset.photo=n;const image=preview.querySelector('.map-preview-media img'),status=preview.querySelector('.map-photo-status');image.src=imgs[n];image.alt=`${street(p)}, photo ${n+1} of ${imgs.length}`;status.innerHTML=photoStatus(n,imgs.length);status.setAttribute('aria-label',`Photo ${n+1} of ${imgs.length}`)});
$('#clearCompare').addEventListener('click',()=>{compared.clear();updateCompare();render()});$('#viewCompare').addEventListener('click',showComparison);$('.compare-close').addEventListener('click',()=>$('#compareDialog').close());
$('#compareContent').addEventListener('click',async e=>{const col=e.target.closest('.compare-property');if(!col)return;const p=listings.find(x=>x._id===col.dataset.id);if(!p)return;if(e.target.closest('.cmp-arrow')){const imgs=photos(p);let n=Number(col.dataset.photo||0)+(e.target.closest('.cmp-next')?1:-1);n=(n+imgs.length)%imgs.length;col.dataset.photo=n;col.querySelector('.compare-media img').src=imgs[n];col.querySelector('.cmp-count b').textContent=n+1;return}if(e.target.closest('.cmp-share')){const url=new URL(rentalUrl(p),location.origin).href;try{if(navigator.share)await navigator.share({title:street(p),url});else{await navigator.clipboard.writeText(url);e.target.textContent='COPIED'}}catch{}}});
const requestedCity=new URLSearchParams(location.search).get('city');if(requestedCity)$('#query').value=requestedCity;
$('#details .close').addEventListener('click',()=>$('#details').close());
$('.menu').addEventListener('click',()=>document.querySelector('header nav').classList.toggle('open'));
load();
