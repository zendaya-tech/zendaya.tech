// ============================================
// Zendaya Technology - Enhanced JavaScript
// ============================================

// Theme Toggle Functionality
const themeToggle = document.getElementById('themeToggle');
const html = document.documentElement;

// Check for saved theme preference or default to 'dark'
const currentTheme = localStorage.getItem('theme') || 'dark';
html.setAttribute('data-theme', currentTheme);

// Toggle theme
themeToggle.addEventListener('click', () => {
    const currentTheme = html.getAttribute('data-theme');
    const newTheme = currentTheme === 'dark' ? 'light' : 'dark';
    
    html.setAttribute('data-theme', newTheme);
    localStorage.setItem('theme', newTheme);
    
    // Add animation class
    themeToggle.style.transform = 'rotate(360deg) scale(1.1)';
    setTimeout(() => {
        themeToggle.style.transform = '';
    }, 400);
});

// Smooth scrolling for navigation links
document.querySelectorAll('a[href^="#"]').forEach(anchor => {
    anchor.addEventListener('click', function (e) {
        e.preventDefault();
        const target = document.querySelector(this.getAttribute('href'));
        if (target) {
            const headerHeight = document.querySelector('.header').offsetHeight;
            const targetPosition = target.offsetTop - headerHeight - 20;
            
            window.scrollTo({
                top: targetPosition,
                behavior: 'smooth'
            });
        }
    });
});

// Header scroll effects
let lastScrollY = window.scrollY;
const header = document.querySelector('.header');

function handleScroll() {
    const currentScrollY = window.scrollY;
    
    // Add scrolled class for styling
    if (currentScrollY > 50) {
        header.classList.add('scrolled');
    } else {
        header.classList.remove('scrolled');
    }
    
    // Hide/show header on scroll
    if (currentScrollY > lastScrollY && currentScrollY > 300) {
        header.style.transform = 'translateY(-100%)';
    } else {
        header.style.transform = 'translateY(0)';
    }
    
    lastScrollY = currentScrollY;
}

// Throttle function for performance
function throttle(func, limit) {
    let inThrottle;
    return function() {
        const args = arguments;
        const context = this;
        if (!inThrottle) {
            func.apply(context, args);
            inThrottle = true;
            setTimeout(() => inThrottle = false, limit);
        }
    }
}

window.addEventListener('scroll', throttle(handleScroll, 10));

// Intersection Observer for scroll animations
const observerOptions = {
    threshold: 0.15,
    rootMargin: '0px 0px -80px 0px'
};

const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
        if (entry.isIntersecting) {
            entry.target.classList.add('visible');
            
            // Stagger animation for children
            const children = entry.target.querySelectorAll('.service-card, .video-card');
            children.forEach((child, index) => {
                setTimeout(() => {
                    child.classList.add('visible');
                }, index * 100);
            });
        }
    });
}, observerOptions);

// Initialize animations on DOM load
document.addEventListener('DOMContentLoaded', () => {
    // Animate service cards
    const serviceCards = document.querySelectorAll('.service-card');
    serviceCards.forEach((card, index) => {
        card.classList.add('fade-in');
        card.style.transitionDelay = `${index * 0.1}s`;
    });
    
    // Animate video cards
    const videoCards = document.querySelectorAll('.video-card');
    videoCards.forEach((card, index) => {
        card.classList.add('fade-in');
        card.style.transitionDelay = `${index * 0.1}s`;
    });
    
    // Observe sections
    const sections = document.querySelectorAll('.services, .videos');
    sections.forEach(section => observer.observe(section));
    
    // Observe section headers
    const sectionHeaders = document.querySelectorAll('.section-header');
    sectionHeaders.forEach(header => {
        header.classList.add('fade-in');
        observer.observe(header);
    });
    
    // Videos container
    const videosContainer = document.querySelector('.videos-container');
    if (videosContainer) {
        videosContainer.classList.add('scale-in');
        observer.observe(videosContainer);
    }
    
    // Trigger initial visible state for hero elements
    setTimeout(() => {
        document.querySelectorAll('.hero-title, .hero-description, .hero-actions').forEach(el => {
            el.style.opacity = '1';
            el.style.transform = 'translateY(0)';
        });
    }, 100);
});

// Mobile menu functionality
const mobileMenu = document.querySelector('.mobile-menu');
const navLinks = document.querySelector('.nav-links');
let isMenuOpen = false;

function toggleMobileMenu() {
    isMenuOpen = !isMenuOpen;
    const spans = mobileMenu.querySelectorAll('span');
    
    if (isMenuOpen) {
        navLinks.style.cssText = `
            display: flex;
            flex-direction: column;
            position: absolute;
            top: 100%;
            left: 0;
            right: 0;
            background: rgba(8, 8, 16, 0.98);
            padding: 2rem;
            border-top: 1px solid rgba(99, 102, 241, 0.2);
            backdrop-filter: blur(30px);
            gap: 0.5rem;
            animation: slideDown 0.3s ease;
        `;
        
        // Animate hamburger to X
        spans[0].style.transform = 'rotate(45deg) translate(6px, 6px)';
        spans[1].style.opacity = '0';
        spans[2].style.transform = 'rotate(-45deg) translate(6px, -6px)';
    } else {
        closeMobileMenu();
    }
}

function closeMobileMenu() {
    isMenuOpen = false;
    navLinks.style.display = 'none';
    navLinks.style.cssText = '';
    
    const spans = mobileMenu.querySelectorAll('span');
    spans[0].style.transform = 'none';
    spans[1].style.opacity = '1';
    spans[2].style.transform = 'none';
}

mobileMenu.addEventListener('click', toggleMobileMenu);

// Close menu on link click
navLinks.addEventListener('click', (e) => {
    if (e.target.classList.contains('nav-link') && window.innerWidth <= 768) {
        closeMobileMenu();
    }
});

// Close menu on outside click
document.addEventListener('click', (e) => {
    if (isMenuOpen && !mobileMenu.contains(e.target) && !navLinks.contains(e.target)) {
        closeMobileMenu();
    }
});

// Close menu on scroll
window.addEventListener('scroll', () => {
    if (isMenuOpen && window.innerWidth <= 768) {
        closeMobileMenu();
    }
});

// Reset on resize
window.addEventListener('resize', () => {
    if (window.innerWidth > 768) {
        navLinks.style.cssText = '';
        isMenuOpen = false;
        const spans = mobileMenu.querySelectorAll('span');
        spans.forEach(span => span.style = '');
    } else if (!isMenuOpen) {
        navLinks.style.display = 'none';
    }
});

// Parallax effect for background elements
function handleParallax() {
    const scrolled = window.pageYOffset;
    const shapes = document.querySelectorAll('.shape');
    
    shapes.forEach((shape, index) => {
        const speed = 0.05 * (index + 1);
        shape.style.transform = `translateY(${scrolled * speed}px)`;
    });
}

window.addEventListener('scroll', throttle(handleParallax, 16));

// Mouse move effect for cards
document.querySelectorAll('.service-card, .video-card').forEach(card => {
    card.addEventListener('mousemove', (e) => {
        const rect = card.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;
        
        const centerX = rect.width / 2;
        const centerY = rect.height / 2;
        
        const rotateX = (y - centerY) / 20;
        const rotateY = (centerX - x) / 20;
        
        card.style.transform = `perspective(1000px) rotateX(${rotateX}deg) rotateY(${rotateY}deg) translateY(-10px)`;
    });
    
    card.addEventListener('mouseleave', () => {
        card.style.transform = '';
    });
});

// Cursor glow effect
const cursorGlow = document.createElement('div');
cursorGlow.className = 'cursor-glow';
cursorGlow.style.cssText = `
    position: fixed;
    width: 400px;
    height: 400px;
    background: radial-gradient(circle, rgba(124, 58, 237, 0.08), transparent 60%);
    border-radius: 50%;
    pointer-events: none;
    z-index: 0;
    transform: translate(-50%, -50%);
    transition: opacity 0.3s ease;
    opacity: 0;
`;
document.body.appendChild(cursorGlow);

let cursorTimeout;
document.addEventListener('mousemove', (e) => {
    cursorGlow.style.left = e.clientX + 'px';
    cursorGlow.style.top = e.clientY + 'px';
    cursorGlow.style.opacity = '1';
    
    clearTimeout(cursorTimeout);
    cursorTimeout = setTimeout(() => {
        cursorGlow.style.opacity = '0';
    }, 1000);
});

// Dynamic particles
function createParticle() {
    const bgAnimation = document.querySelector('.bg-animation');
    if (!bgAnimation) return;
    
    const particle = document.createElement('div');
    particle.style.cssText = `
        position: absolute;
        width: ${Math.random() * 3 + 1}px;
        height: ${Math.random() * 3 + 1}px;
        background: ${Math.random() > 0.5 ? '#7c3aed' : '#0ea5e9'};
        border-radius: 50%;
        pointer-events: none;
        left: ${Math.random() * 100}%;
        bottom: 0;
        opacity: 0;
        animation: particleRise ${Math.random() * 4 + 6}s linear forwards;
    `;
    
    bgAnimation.appendChild(particle);
    
    setTimeout(() => particle.remove(), 10000);
}

setInterval(createParticle, 3000);

// Add particle animation
const particleStyle = document.createElement('style');
particleStyle.textContent = `
    @keyframes particleRise {
        0% { transform: translateY(0) scale(0); opacity: 0; }
        10% { opacity: 0.6; transform: scale(1); }
        90% { opacity: 0.4; }
        100% { transform: translateY(-100vh) scale(0.5); opacity: 0; }
    }
    
    @keyframes slideDown {
        from { opacity: 0; transform: translateY(-10px); }
        to { opacity: 1; transform: translateY(0); }
    }
`;
document.head.appendChild(particleStyle);

// Active nav link on scroll - Disabled (social icons only)
// function updateActiveNavLink() {
//     const sections = document.querySelectorAll('section[id]');
//     const navLinks = document.querySelectorAll('.nav-link');
//     
//     let current = '';
//     
//     sections.forEach(section => {
//         const sectionTop = section.offsetTop - 150;
//         if (window.scrollY >= sectionTop) {
//             current = section.getAttribute('id');
//         }
//     });
//     
//     navLinks.forEach(link => {
//         link.classList.remove('active');
//         if (link.getAttribute('href') === `#${current}`) {
//             link.classList.add('active');
//         }
//     });
// }

// window.addEventListener('scroll', throttle(updateActiveNavLink, 100));

// Smooth reveal for hero elements
window.addEventListener('load', () => {
    const heroElements = document.querySelectorAll('.hero-title, .hero-description, .hero-actions, .app-mockup');
    
    heroElements.forEach((el, index) => {
        el.style.opacity = '0';
        el.style.transform = 'translateY(30px)';
        el.style.transition = 'all 0.8s cubic-bezier(0.4, 0, 0.2, 1)';
        
        setTimeout(() => {
            el.style.opacity = '1';
            el.style.transform = 'translateY(0)';
        }, 200 + (index * 150));
    });
});

// Console branding
console.log('%c🚀 Zendaya Technology', 'font-size: 24px; font-weight: bold; color: #7c3aed;');
console.log('%c💜 Innovation • Créativité • Excellence', 'font-size: 14px; color: #8b5cf6;');
console.log('%c🌐 https://zendaya.tech', 'font-size: 12px; color: #0ea5e9;');
