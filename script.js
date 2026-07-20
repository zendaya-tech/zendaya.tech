const root = document.documentElement;
const header = document.querySelector('.site-header');
const themeToggle = document.getElementById('themeToggle');
const menuToggle = document.getElementById('menuToggle');
const mobilePanel = document.getElementById('mobilePanel');
const accordionItems = document.querySelectorAll('.accordion-item');

const savedTheme = localStorage.getItem('theme') || 'dark';
root.setAttribute('data-theme', savedTheme);

themeToggle?.addEventListener('click', () => {
    const nextTheme = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    root.setAttribute('data-theme', nextTheme);
    localStorage.setItem('theme', nextTheme);
});

menuToggle?.addEventListener('click', () => {
    menuToggle.classList.toggle('active');
    mobilePanel.classList.toggle('open');
});

document.querySelectorAll('a[href^="#"]').forEach((link) => {
    link.addEventListener('click', (event) => {
        const target = document.querySelector(link.getAttribute('href'));
        if (!target) return;

        event.preventDefault();
        mobilePanel?.classList.remove('open');
        menuToggle?.classList.remove('active');

        const offset = header ? header.offsetHeight + 24 : 0;
        window.scrollTo({
            top: target.getBoundingClientRect().top + window.scrollY - offset,
            behavior: 'smooth'
        });
    });
});

accordionItems.forEach((item) => {
    item.addEventListener('mouseenter', () => {
        accordionItems.forEach((panel) => panel.classList.remove('active'));
        item.classList.add('active');
    });

    item.addEventListener('focusin', () => {
        accordionItems.forEach((panel) => panel.classList.remove('active'));
        item.classList.add('active');
    });
});

let lastScroll = window.scrollY;
let ticking = false;

function updateHeader() {
    const current = window.scrollY;
    header?.classList.toggle('scrolled', current > 20);

    if (header) {
        const shouldHide = current > lastScroll && current > 420 && !mobilePanel?.classList.contains('open');
        header.style.transform = shouldHide ? 'translateY(-120%)' : 'translateY(0)';
    }

    lastScroll = current;
    ticking = false;
}

window.addEventListener('scroll', () => {
    if (!ticking) {
        window.requestAnimationFrame(updateHeader);
        ticking = true;
    }
});

function splitScrubText() {
    document.querySelectorAll('.scrub-text').forEach((element) => {
        const words = element.textContent.trim().split(/\s+/);
        element.innerHTML = words.map((word) => `<span class="word">${word}</span>`).join(' ');
    });
}

function initGsap() {
    if (!window.gsap || !window.ScrollTrigger) {
        document.querySelectorAll('.image-reveal, .hero-copy').forEach((element) => {
            element.style.opacity = '1';
            element.style.transform = 'none';
        });
        return;
    }

    gsap.registerPlugin(ScrollTrigger);

    gsap.from('.hero-copy > *', {
        opacity: 0,
        y: 34,
        duration: 1,
        ease: 'power3.out',
        stagger: 0.12
    });

    gsap.from('.hero-art', {
        opacity: 0,
        scale: 0.88,
        rotate: -2,
        duration: 1.25,
        ease: 'power3.out',
        delay: 0.1
    });

    gsap.utils.toArray('.image-reveal').forEach((element) => {
        gsap.fromTo(element,
            { opacity: 0.62, scale: 0.9, y: 34 },
            {
                opacity: 1,
                scale: 1,
                y: 0,
                ease: 'none',
                scrollTrigger: {
                    trigger: element,
                    start: 'top 92%',
                    end: 'bottom 18%',
                    scrub: true
                }
            }
        );
    });

    gsap.utils.toArray('.scrub-text .word').forEach((word, index, words) => {
        gsap.to(word, {
            opacity: 1,
            ease: 'none',
            scrollTrigger: {
                trigger: '.method',
                start: 'top 70%',
                end: 'bottom 45%',
                scrub: true
            },
            delay: index / Math.max(words.length, 1)
        });
    });

    if (window.matchMedia('(min-width: 1061px)').matches) {
        ScrollTrigger.create({
            trigger: '.method',
            start: 'top 110px',
            end: 'bottom bottom',
            pin: '.method-pin',
            pinSpacing: false
        });
    }
}

splitScrubText();
window.addEventListener('load', initGsap);
