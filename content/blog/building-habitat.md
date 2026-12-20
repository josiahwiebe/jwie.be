---
title: Building my own Skylight
slug: building-habitat
date: '2026-12-18T20:11:20.000Z'
updated: '2026-12-18T20:11:20.000Z'
excerpt: >-
  I rescued an iPad destined for recycling and created a kitchen wall display
  for my family.
published: true
---
_I rescued an iPad destined for recycling and created a kitchen wall display for my family._

A few weeks ago I [reviewed the HomeView](https://jwww.me/blog/homeview-the-family-device-ive-been-waiting-for) and sent it back. I wanted a family calendar my kids could use without having their own devices. What I got was an extra-large Apple Watch.

Four days after publishing that, I made the first commit on my own version. It's called Habitat, and it runs on an iPad in our kitchen.

^^^
![The Today screen: a large clock, the next two events, tonight's dinner and a portrait for each kid](/img/building-habitat/today-eloise-hayes-27ac847e.jpg)
^^^ The Today screen. All of the screenshots here use a fictitious family.

## How I got here so quickly

I didn't start from a blank page. In October, Wes Bos shared how he [hacked a $50 smart photo frame into a family dashboard](https://wesbos.com/hacking-smart-photo-frames). These frames are basically cheap Android tablets, and his point was that if you paid for the hardware, you should be able to run whatever you want on it. [The video](https://www.youtube.com/watch?v=ZLycoUMltNI) is well worth a watch.

My plan was to buy a frame and do the same. The first version of Habitat was even built to run on the older version of Chrome those frames ship with. But then I thought, if I’m buying something anyway, why not buy a Hearth? Then I realized it required a subscription, and reconsidered.

So I bought nothing, and put it on an iPad instead. Wes’s project is a big part of why I got here so quickly.

## What it does

The Today screen answers the questions we ask each other all day. What time is it? What's next? What's for dinner? Is everyone ready for school? And most importantly "what can I have for snack"?

Each kid has a portrait with a ring around it, and the ring fills in as they work through their morning. Tapping the portrait opens their list. Tapping a row checks it off. There are no profiles to set up, no Apple IDs and no invitations to my Home.

^^^
![A kid's morning list, with one large row for each step](/img/building-habitat/sheet-eloise-hayes-a0051795.jpg)
^^^ One tap to open, one tap per step.

Behind that are the rest of the things a family display should have:

- A shared calendar, coloured by person
- Routines, chores and rewards, with credits the kids can save up
- A week of dinners, and a button that puts the ingredients on the shopping list
- Family photos from an iCloud Shared Album when nobody is using it
- Lights, the thermostat and the cameras, including a full-screen view when the doorbell rings

It's a web app, so the same thing runs on our phones. Anything a parent should decide sits behind a PIN.

^^^
![The week view of the calendar, with events coloured by person](/img/building-habitat/calendar-eloise-hayes-ab665b6f.jpg)
^^^ Events that belong to both kids get both colours.

A couple of iOS Shortcuts fill in the rest. I keep my recipes in [Crouton](https://crouton.app), and a Shortcut keeps them in sync with Habitat, so they’re already there when we plan dinner. Another updates my current location, so the family can see who’s where without asking. The wall only gets a place name, and it disappears after 12 hours.

## Designing for three metres away

Most of what I build is used by one person sitting in front of a screen. This gets read from across the kitchen by someone holding a frying pan, and tapped by a kid who may not want to read at all. 

I still got it wrong a few times. I complained that the HomeView's display was "almost comically small", but my first Today screen was almost comically large. I shrank everything by about a quarter. It was also too busy with every routine step on the page, which is how the portraits came about.

## Building for a screen that never closes

The client is Solid with TanStack Router and TanStack DB. The server is Hono with everything stored in a single SQLite file. The first version was plain JavaScript, and I replaced it shortly after proving it out.

A web page that stays open for weeks has different problems from one you visit:

- **It has to update itself.** Nobody is going to refresh the kitchen wall. It looks for a new build every five minutes and waits for a quiet moment to reload.
- **It has to survive the server going away.** The last known day stays on screen with a small "Not connected" line until the server is back.
- **It has to go easy on memory.** Our shared album has around 800 photos, and the first version of the Photos page downloaded the full-size files to make its thumbnails. In my test browser, filling the first screen went from 3.1 seconds to 0.3 once the server kept small copies.
- **It has to make noise.** Safari won't play a sound until someone has touched the page, so a piano practice timer started on a phone would end silently on the wall. Now any tap on the wall unlocks the chime.

The iPad is also stuck on iPadOS 16.7, which rules out some newer browser features. That's fine. It was already paid for.

## Letting the agents in

Habitat also has an MCP server, so an AI assistant can read the calendar, plan a dinner, or add milk to the shopping list. The change shows up on the wall right away, marked with who added it.

It’s connected to Claude Duet, Grok Bot, ChatGPT – tools I work in every day. When I’m working on a recipe, these tools already know to ask to add the ingredients to my grocery list, or put the meal on the meal plan. 

An agent can also suggest something for a school bag, like library books on library day. These still require approval by the parents.

## Should you build one?

Skylight and Hearth exist, and they come with support. But building this is also a lot of fun!

Habitat is built for exactly one family. Our town and time zone are written into the code. There's no onboarding, because everyone who will ever use it lives here. That's what made it possible: I could skip everything a product needs and spend the time on what we need.

I said I was looking forward to a "HomeView Max". I think I'm good for now.
