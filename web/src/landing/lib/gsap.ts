// GSAP and its plugins, registered once. Only the landing page imports this, so the game's bundle never carries it.
import { gsap } from 'gsap';
import { MotionPathPlugin } from 'gsap/MotionPathPlugin';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger, MotionPathPlugin);

export { gsap, MotionPathPlugin, ScrollTrigger };
