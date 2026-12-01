// FAQs under the plans on /plans. The same text feeds the FAQ accordion (PlansFaq) and the
// FAQPage schema (page.js), so Google sees exactly what users see. Keep answers plain text.
// Every answer must match how plans really work (probroker-api creditService / subscriptionController).
export const PLANS_FAQ = [
  {
    question: 'What is an AllFlats plan?',
    answer: 'An AllFlats plan lets you get the phone number of property owners and contact them directly, with zero brokerage. Use it to find flats, houses and other properties for rent or sale in Ahmedabad, Gandhinagar and Pune without paying a broker.',
  },
  {
    question: 'How do contacts work in a plan?',
    answer: 'Each plan comes with a set number of contacts. One contact is used when you open the phone number of a new property. Opening the same property again is free, and so is viewing the number on your own listing.',
  },
  {
    question: 'Do I get anything free before buying a plan?',
    answer: 'Yes. Every new account gets 3 free coins on sign-up. Each coin opens one property owner’s number, so you can try AllFlats before you pick a plan.',
  },
  {
    question: 'What is the plan validity?',
    answer: 'Your plan starts the moment your payment is successful and stays active for the number of months you choose. You can see the exact expiry date and contacts left anytime on the My Plan page.',
  },
  {
    question: 'What happens to unused contacts when my plan expires?',
    answer: 'Contacts from a plan can be used only while that plan is active. Unused plan contacts end with the plan, so pick a plan size and duration that fit your search.',
  },
  {
    question: 'Can I buy another plan while one is active?',
    answer: 'Yes. Contacts from all your active plans add up. When you open a number, the contact is taken from the plan that expires first, then from your free coins.',
  },
  {
    question: 'Which plan should I choose?',
    answer: 'If you plan to shortlist and call only a few properties, a smaller plan works well. If you want to compare many options across localities, a plan with more contacts and a longer duration gives you better value per month.',
  },
  {
    question: 'Where can I find the numbers I have already opened?',
    answer: 'Every number you open is saved in My Contacts, so you can call or WhatsApp the owner again anytime without using another contact.',
  },
  {
    question: 'How can I pay, and can I use a coupon?',
    answer: 'You can pay securely through Razorpay using UPI, debit or credit card, or net banking. If you have a coupon code, apply it on the Review & Pay page before you pay to see your discounted price.',
  },
  {
    question: 'What if my payment fails or money is deducted but the plan is not active?',
    answer: 'If a payment fails, no plan is charged and you can try again. If money was deducted but your plan did not activate, it is refunded automatically by the payment gateway, or you can contact our support team with your payment details.',
  },
  {
    question: 'Is there a refund or cancellation policy?',
    answer: 'Refunds and cancellations follow the AllFlats Terms & Conditions. For any issue with your plan, contact our support team and we will help you.',
  },
];
