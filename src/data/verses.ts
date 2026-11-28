// The Sibanverse — amenity chapters from the Siban brochure.
// hotspot: plan coords (x east, y south, metres) + height above ground.
// view: camera offset from the framed point `at` (default: the hotspot) used by the fly-to and the
// tour. The offsets come from an occlusion search over the real model: each one sees the amenity
// past the towers, trees and glass (see the verify-3d skill to re-check after moving things).

import type { Verse } from './types';

export const VERSES: Verse[] = [
  {
    id: 'clubverse',
    name: 'Clubverse',
    tagline: 'Feel like you belong',
    color: '#2f8ea3',
    image: '/img/renders/pool-deck.webp',
    gallery: [
      { src: '/img/renders/pool-deck.webp', caption: 'Pool deck with sit-out' },
      { src: '/img/renders/pool.webp', caption: 'Swimming pool' },
      { src: '/img/renders/cooling-towers.webp', caption: 'Party lawn & terracotta coolers' },
      { src: '/img/renders/lounge.webp', caption: 'Lounge' },
      { src: '/img/gallery/meeting-room.webp', caption: 'Meeting room' },
    ],
    summary:
      'A podium-level club of 60+ lifestyle amenities across one lakh sq. ft. — pool deck, party lawn, double-height lounge, banquet hall and a movie theatre.',
    items: ['Swimming & splash pools', 'Jacuzzi', 'Pool deck with open-to-sky seating', 'Party lawn podium', 'Double-height club lounge', 'Banquet hall', 'Avant-garde movie hall', 'Spa & salon', 'Juice bar & café', 'Music room', 'Library & co-working', 'Pet plaza', 'BBQ area', 'Senior citizen plaza'],
    hotspot: { x: 19, y: 92, h: GROUND() + 3 },
    view: { dx: -42.7, dy: 29.2, dz: -7.5, at: { x: 19, y: 90.5, h: GROUND() + 0.5 } },
  },
  {
    id: 'funverse',
    name: 'Funverse',
    tagline: 'A well-deserved pause',
    color: '#3d8a3a',
    image: '/img/renders/pickleball.webp',
    gallery: [
      { src: '/img/renders/pickleball.webp', caption: 'Pickleball court' },
      { src: '/img/renders/badminton.webp', caption: 'Double badminton court' },
      { src: '/img/gallery/sports-turf.webp', caption: 'Sports turf' },
      { src: '/img/gallery/gym.webp', caption: 'Gymnasium' },
    ],
    summary: 'Courts, pitches and studios for every kind of play — from box cricket to a pickleball court and a fully equipped gymnasium.',
    items: ['Box cricket pitch', 'Pickleball court', 'Double badminton court', 'Basketball court', 'Gymnasium & open-air gym', 'Kick-boxing area', 'Pilates & Zumba studio', 'Indoor game zones', 'Kids’ play zone', 'Mini golf', 'Wall climbing', 'Walking track'],
    hotspot: { x: 44, y: 24, h: 13 },
    view: { dx: 21, dy: 17.9, dz: -3.7, at: { x: 43.1, y: 24.65, h: 10.4 } },
  },
  {
    id: 'skyverse',
    name: 'Skyverse',
    tagline: 'Ascend to a poised lifestyle',
    color: '#5f7fb8',
    image: '/img/renders/sky-garden.webp',
    gallery: [
      { src: '/img/renders/sky-garden.webp', caption: 'Refuge sky garden between blocks' },
      { src: '/img/renders/terrace.webp', caption: 'Terrace amenities' },
      { src: '/img/renders/terrace-night.webp', caption: 'Terrace at night' },
      { src: '/img/renders/aerial.webp', caption: 'Roof gardens from above' },
    ],
    summary: 'Sky gardens bridge the blocks at refuge levels, and the terrace opens up with swings, a yoga deck, a walking track and a party lawn.',
    items: ['Sky gardens between blocks', 'Terrace swing area', 'Yoga deck', 'Terrace walking track', 'Terrace party lawn', 'Stargazing sit-out', 'Terrace O₂ sitting area'],
    hotspot: { x: 48, y: 24, h: 60 },
    view: { dx: 20.2, dy: 13.6, dz: 0, at: { x: 47.5, y: 24, h: 61 } },
  },
  {
    id: 'futureverse',
    name: 'Futureverse',
    tagline: 'Where life converges',
    color: '#b07a45',
    image: '/img/renders/retail-corner.webp',
    gallery: [
      { src: '/img/renders/retail-corner.webp', caption: 'Retail corner' },
      { src: '/img/gallery/retail-strip.webp', caption: 'High-street retail arcade' },
      { src: '/img/gallery/retail-arcade.webp', caption: 'Showrooms along the main road' },
    ],
    summary: 'A high street of showrooms and retail with 20-ft wide frontages on the ground and first floors, wrapping the main roads. Shop names on the model follow the brochure’s artist’s impressions.',
    items: ['High-street retail', '20-ft wide shop frontages', 'Retail plaza', 'Convenience store', 'Curated dining & cafés'],
    hotspot: { x: 0, y: 100, h: 4 },
    view: { dx: -52, dy: 20, dz: 22, at: { x: 0, y: 100, h: 6 } }, // along the shopfronts
  },
  {
    id: 'innoverse',
    name: 'Innoverse',
    tagline: 'A peek into the future',
    color: '#e5812e',
    image: '/img/renders/foyer.webp',
    gallery: [
      { src: '/img/renders/foyer.webp', caption: 'Double-height entrance foyer' },
      { src: '/img/gallery/entrance-lobby.webp', caption: 'Block entrances on the driveway' },
      { src: '/img/renders/living.webp', caption: 'Living room with balcony' },
    ],
    summary: 'Grand double-height air-conditioned foyers, a private balcony for every home and Grade ‘A’ residences with customisable interiors.',
    items: ['Double-height AC entrance foyers', 'Private balcony in every home', 'Grade ‘A’ residences', 'Pre-designed, customisable interiors'],
    hotspot: { x: 53, y: 98, h: 4 },
    view: { dx: 25.6, dy: 17.5, dz: 4.5, at: { x: 53, y: 99, h: 4 } },
  },
  {
    id: 'artverse',
    name: 'Artverse',
    tagline: 'Appeal to aesthetics',
    color: '#d6334a',
    image: '/img/renders/lounge.webp',
    gallery: [
      { src: '/img/renders/lounge.webp', caption: 'Art-inspired lounge' },
      { src: '/img/gallery/art-gallery.webp', caption: 'Curated art' },
      { src: '/img/gallery/art-gallery-2.webp', caption: 'Art in common spaces' },
    ],
    summary: 'A curated art experience on every floor, sculptural elements in common spaces and art-inspired foyers, lounges and cafés.',
    items: ['Curated art on every floor', 'Sculptural common spaces', 'Art-inspired foyers & lounges', 'Art & craft room'],
    hotspot: { x: 53, y: 72, h: 4 },
    view: { dx: 25.6, dy: 17.5, dz: -4.5, at: { x: 53, y: 70.6, h: 4 } },
  },
  {
    id: 'techverse',
    name: 'Techverse',
    tagline: 'The matrix of innovation',
    color: '#b08d2e',
    image: '/img/renders/cooling-towers.webp',
    gallery: [
      { src: '/img/renders/cooling-towers.webp', caption: 'Natural cooling towers' },
      { src: '/img/gallery/district-cooling.webp', caption: 'GIFT City district cooling' },
      { src: '/img/gallery/utility-tunnel.webp', caption: 'GIFT City utility tunnel' },
    ],
    summary: 'Powered by GIFT City’s district cooling and utility tunnels, with an integrated building management system and natural cooling towers.',
    items: ['Centralised chilled-water HVAC', 'District cooling system', 'Automated waste management', 'Integrated Building Management System (IBMS)', 'High-speed internet & automated access', 'Natural cooling towers'],
    hotspot: { x: 27, y: 24, h: GROUND() + 11 },
    view: { dx: -11.1, dy: 13.1, dz: 30.4, at: { x: 27.8, y: 23.2, h: GROUND() + 5.1 } },
  },
  {
    id: 'timeverse',
    name: 'Timeverse',
    tagline: 'Never stuck in time',
    color: '#5b2a86',
    image: '/img/renders/tower-rain.webp',
    gallery: [
      { src: '/img/renders/tower-rain.webp', caption: 'Siban' },
      { src: '/img/gallery/stack-parking.webp', caption: 'Mechanical stack parking' },
    ],
    summary: '20 high-speed elevators with destination control and four levels of basement parking for about 1,800 cars with valet and mechanical parking.',
    items: ['Intelligent Destination Control Elevators', '20 high-speed elevators', 'Service & stretcher lifts in every block', '4 basement levels · ~1,800 cars', 'Valet + mechanical parking', 'Separate entry/exit ramps'],
    hotspot: { x: 56, y: 48, h: 1 },
    view: { dx: 35, dy: 14.4, dz: 6.2, at: { x: 55, y: 40, h: 2.5 } },
  },
  {
    id: 'careverse',
    name: 'Careverse',
    tagline: 'A realm of comfort',
    color: '#5c6b7a',
    image: '/img/renders/living.webp',
    gallery: [
      { src: '/img/renders/living.webp', caption: 'Homes built for comfort' },
      { src: '/img/gallery/staff-lounge.webp', caption: 'Dedicated staff spaces' },
    ],
    summary: 'Inclusive by design — wheelchair-accessible ramps, accessible restrooms, reserved parking, a medical room and dedicated staff spaces.',
    items: ['Wheelchair-accessible ramps', 'Accessible restrooms', 'Reserved parking', 'Medical room', 'Parcel & letterbox rooms', 'Drivers’ lounge & staff areas'],
    hotspot: { x: 53, y: 40, h: 3 },
    view: { dx: 17.3, dy: 26, dz: -3, at: { x: 53, y: 45.4, h: 3 } },
  },
  {
    id: 'investverse',
    name: 'Investverse',
    tagline: 'The multiverse of opportunities',
    color: '#9c8a3c',
    image: '/img/renders/towers-dusk.webp',
    gallery: [
      { src: '/img/renders/towers-dusk.webp', caption: 'Siban at dusk' },
      { src: '/img/gallery/gift-city.webp', caption: 'GIFT City' },
      { src: '/img/gallery/gift-city-2.webp', caption: 'GIFT City skyline' },
    ],
    summary: 'From high-street retail for leasing to short and long stays, serviced apartments and corporate housing in India’s IFSC.',
    items: ['High-street retail for leasing', 'Long-term & short-term stays', 'Fully-serviced corporate housing', 'Serviced apartments', 'Cosy homestays'],
    hotspot: { x: 27, y: 144, h: 4 },
    view: { dx: 8, dy: 31.2, dz: 45.5, at: { x: 27, y: 143, h: 4 } },
  },
];

function GROUND() { return 5.4; }

// one loop round the site: south and west retail, the podium club, the east lobbies and ramps,
// the north courts and cooling towers, then up to the sky gardens and back out
export const TOUR = ['overview', 'investverse', 'futureverse', 'clubverse', 'innoverse', 'artverse', 'careverse', 'timeverse', 'funverse', 'techverse', 'skyverse', 'overview'];
