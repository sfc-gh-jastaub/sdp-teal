-- Teal Enterprises demo: draft the 18 example messages (3 per scenario per business) with Cortex
-- AI_COMPLETE. Run once; the results are pasted into src/lib/teal/messages.ts so previews are instant.
-- Personal data in the prompts is already masked (greetings use a title + surname or a site name).
WITH r (id, brand, channel, greeting, signoff, facts) AS (
  SELECT * FROM VALUES
  ('ins-h-1','Teal Insurance','email to a health policyholder','Dear Mr Tan','Rachel Tan, Area Manager, Teal Insurance',
   'Haze is forecast for Singapore with PSI above 150 from 17 Oct. He had a hospital stay for asthma in March 2026 and lives in Jurong West. Offer a free proactive GP review at a Teal panel clinic near Jurong West within the next 7 days, booked in the Teal Insurance app at no cost. Add two short haze tips (stay indoors when PSI is high, keep his inhaler with him).'),
  ('ins-h-2','Teal Insurance','email to a health policyholder','Dear Priya','Rachel Tan, Area Manager, Teal Insurance',
   'Haze is forecast for Singapore with PSI above 150 from 17 Oct. Her last asthma inhaler refill was 74 days ago. Remind her to refill her asthma medicine before the haze, at any Teal panel pharmacy, covered by her plan. Add one short haze tip.'),
  ('ins-h-3','Teal Insurance','email to a health policyholder','Dear Mr Lim','Rachel Tan, Area Manager, Teal Insurance',
   'Haze is forecast for Singapore with PSI above 150 from 17 Oct. He has a respiratory history (a bronchitis claim in 2024). A free pack of N95 masks is on its way to his home address, free of charge. Add two short haze tips.'),
  ('ins-f-1','Teal Insurance','SMS-length email to a motor policyholder','Dear Ahmad','Teal Insurance Motor',
   'A heavy rain warning is out for 14:00 to 20:00 today and flash floods are possible near Bukit Timah, where his car is registered to a basement car park. He has made a flood claim before. A Teal tow truck is on standby for him today: one call to the Teal 24-hour motor line and it comes. If it is safe, move the car out of the basement before 14:00, and never drive through flood water.'),
  ('ins-f-2','Teal Insurance','SMS-length email to a motor policyholder','Dear Ms Chua','Teal Insurance Motor',
   'A heavy rain warning is out for 14:00 to 20:00 today and flash floods are possible near Stamford Canal, where her car is registered. Move the car to higher ground if she can and do not drive through flood water. She has flood cover: if the car floods, do not start the engine, take photos and call the Teal 24-hour motor line.'),
  ('ins-f-3','Teal Insurance','SMS-length email to a motor policyholder','Dear Mr Goh','Teal Insurance Motor',
   'A heavy rain warning is out for 14:00 to 20:00 today and flash floods are possible near Tampines Ave 10, where his car is registered. Safety warning: move the car to higher ground before 14:00 if he can, and do not drive through flood water.'),
  ('aut-h-1','Teal Motors','email to a car owner','Dear Mr Ng','Marcus Lim, Area Manager, Teal Motors',
   'Haze is forecast for Singapore with PSI above 150 from 17 Oct, which clogs cabin air filters. His car is a 2016 Toyota Camry and he reported an air-con problem in June 2026. Offer him a priority service slot this week for an air-con check and PM2.5 cabin filter, with a free courtesy pick-up and drop-off from his home in Jurong East. He can book with one reply or in the Teal Motors app.'),
  ('aut-h-2','Teal Motors','email to a car owner','Dear Sharon','Marcus Lim, Area Manager, Teal Motors',
   'Haze is forecast for Singapore with PSI above 150 from 17 Oct. Her 2021 Honda Vezel last had its cabin filter changed in November 2025. Offer 20% off a PM2.5 cabin filter if she books a slot now, at the Teal Motors service centre nearest Bukit Panjang. Slots fill fast in haze weeks.'),
  ('aut-h-3','Teal Motors','email to a car owner','Dear Rajesh','Marcus Lim, Area Manager, Teal Motors',
   'Haze is forecast for Singapore with PSI above 150 from 17 Oct. Give one haze driving tip for his 2023 Mazda 3 (switch the air-con to recirculate) and tell him a free cabin-filter check is waiting at his next service visit.'),
  ('aut-f-1','Teal Motors','internal message to a dealership manager','Hi Ubi team','Teal Motors Campaign Agent, for Marcus Lim',
   'A heavy rain warning is out for 14:00 to 20:00 today and the Ubi dealership is next to a flood-prone drain. Action: move all 58 vehicles from the basement lot to the Changi logistics yard before 13:00 (transport is booked for 10:30) and sandbag the service bay entrances before 13:30. Confirm with one reply when done.'),
  ('aut-f-2','Teal Motors','email to a customer','Dear Daniel','Marcus Lim, Area Manager, Teal Motors',
   'A heavy rain warning is out for 14:00 to 20:00 today. His new car delivery at the Tampines dealership was due at 16:30 today. For his safety and to protect the new car, offer to move the handover to tomorrow at 10:00, 14:00 or 17:00, with a full tank on us. He can reply with the time that suits him. Apologise briefly.'),
  ('aut-f-3','Teal Motors','internal message to a dealership manager','Hi Kaki Bukit team','Teal Motors Campaign Agent, for Marcus Lim',
   'A heavy rain warning is out for 14:00 to 20:00 today. Action: move the 41 vehicles on the ground-floor showroom and forecourt to the upper deck before 13:30. Keep keys tagged by bay. Confirm with one reply when done.'),
  ('ene-h-1','Teal Energy','internal message to a station manager','Hi Bukit Timah team','Siti Rahman, Area Manager, Teal Energy',
   'Haze is forecast for Singapore with PSI above 150 from 17 Oct. Bukit Timah is a top-footfall station and mask stock covers only 2 days. A rush supplier order of N95 masks, eye drops and bottled water arrives tomorrow at 07:00, and a loyalty-app promotion for your store goes live on 17 Oct. Please make shelf space at the front of the store.'),
  ('ene-h-2','Teal Energy','internal message to a station manager','Hi Clementi team','Siti Rahman, Area Manager, Teal Energy',
   'Haze is forecast for Singapore with PSI above 150 from 17 Oct. Clementi has 2.5 days of stock cover for masks and eye drops. A stock transfer from the Pasir Ris station (low risk) arrives today at 18:00. Please receive it and put masks at the front of the store.'),
  ('ene-h-3','Teal Energy','internal message to a station manager','Hi Jurong West team','Siti Rahman, Area Manager, Teal Energy',
   'Haze is forecast for Singapore with PSI above 150 from 17 Oct. Jurong West has 6 days of stock cover. Please move N95 masks, eye drops and bottled water to the front of the store and next to the counter today.'),
  ('ene-f-1','Teal Energy','internal message to a station manager','Hi Bukit Timah team','Teal Energy Campaign Agent, for Siti Rahman',
   'A heavy rain warning is out for 14:00 to 20:00 today. The tank fill point is 120 m from the Bukit Timah Canal. Action: secure and cap the fill points before 13:30, and be ready to close the two pumps nearest the drain if water rises. Today''s 15:10 delivery is cancelled and rebooked for after the warning.'),
  ('ene-f-2','Teal Energy','internal message to a station manager','Hi Ang Mo Kio team','Teal Energy Campaign Agent, for Siti Rahman',
   'A heavy rain warning is out for 14:00 to 20:00 today. Today''s 17:40 fuel delivery is delayed until the warning ends. The tank is at 62%, which covers sales until tomorrow morning. No action needed beyond the usual checks.'),
  ('ene-f-3','Teal Energy','internal message to fuel logistics','Hi dispatch team','Teal Energy Campaign Agent, for Siti Rahman',
   'A heavy rain warning is out for 14:00 to 20:00 today. Action: bring forward 4 deliveries to hotspot stations so tanks are filled before 13:00, using tankers T-07 and T-11. The station list and new times are in the dispatch board. Confirm with one reply.')
)
SELECT id,
  AI_COMPLETE('claude-sonnet-4-5',
    'You write short messages for ' || brand || ', part of Teal Enterprises in Singapore. Write one ' || channel || '. ' ||
    'Greeting: "' || greeting || '". Situation: ' || facts || ' ' ||
    'Rules: plain British English, calm and warm, 60 to 110 words in the body, one clear action, no emojis, no markdown, ' ||
    'no placeholders in square brackets, no phone numbers, sign off with: ' || signoff || '. ' ||
    'Output exactly: a first line starting "SUBJECT: ", then a blank line, then the body including the greeting and sign-off.') AS draft
FROM r
ORDER BY id;
