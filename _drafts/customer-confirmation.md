# PlasterQuote UK customer confirmation

Draft only. This file does not send email. Keep it outside the published site.

Use the Formspree auto-response action on the shared quotation form. Confirm Business template access and a verified sending domain first. Use the submitted email field as recipient. Select the custom template for the customer response only. Keep the internal notification separate.

**Sender name** PlasterQuote UK

**Subject** We’ve received your PlasterQuote UK enquiry

## HTML tab

```html
<div class="receipt">
  <div class="brand">PlasterQuote UK</div>
  <h1>We’ve received your quotation request</h1>
  <p>Hi {{name}},</p>
  <p>Thanks for sending your project details. Please keep this reference for any follow-up.</p>
  <p class="reference">{{enquiry_reference}}</p>
  <h2>Your estimated price</h2>
  <p class="price">{{estimated_price}}</p>
  <p>This estimate is based on the details you entered. A plasterer may need to inspect the surfaces before confirming a price. No work or visit has been booked.</p>
  <h2>Project summary</h2>
  <p>Area to plaster &nbsp; <strong>{{project_area}}</strong></p>
  <div class="rooms">{{project_measurements}}</div>
  <p>To correct any details, email <a href="mailto:plasterquoteuk@gmail.com">plasterquoteuk@gmail.com</a> and include your reference.</p>
  <p>Thank you,<br>PlasterQuote UK</p>
  <p class="footer"><a href="{{_unsubscribe}}">Unsubscribe</a></p>
</div>
```

## CSS tab

```css
.receipt { max-width:560px; margin:auto; font:16px/1.55 Arial,sans-serif; color:#24221e; background:#fff; padding:16px; overflow-wrap:anywhere; }
.brand { color:#efcf90; background:#141414; padding:18px; font-size:21px; font-weight:bold; }
h1 { font-size:24px; line-height:1.25; }
h2 { font-size:18px; margin:22px 0 4px; }
.reference { padding:12px; background:#faf3df; font-weight:bold; }
.price { font-size:24px; margin:4px 0; font-weight:bold; }
.rooms { white-space:pre-wrap; }
a { color:#694b0c; }
.footer { border-top:1px solid #ddd; padding-top:12px; font-size:13px; }
```

## Test before enabling

Preview with sample values. With an authorised test address, check both calculators, line breaks for multiple rooms, the estimate and reference against the screen, and the unsubscribe link. Confirm that rejected submissions send no confirmation. Check the privacy notice covers confirmation emails before launch.
