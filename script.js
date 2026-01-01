// Smooth scrolling for navigation links
document.querySelectorAll('a[href^="#"]').forEach(anchor => {
    anchor.addEventListener('click', function (e) {
        e.preventDefault();
        const target = document.querySelector(this.getAttribute('href'));
        if (target) {
            const headerHeight = document.querySelector('.header').offsetHeight;
            const targetPosition = target.offsetTop - headerHeight;
            
            window.scrollTo({
                top: targetPosition,
                behavior: 'smooth'
            });
        }
    });
});

// Header background on scroll
let lastScrollY = window.scrollY;
const header = document.querySelector('.header');

window.addEventListener('scroll', () => {
    const currentScrollY = window.scrollY;
    
    // Close mobile menu on scroll (only on mobile)
    if (isMenuOpen && window.innerWidth <= 768) {
        isMenuOpen = false;
        navLinks.style.display = 'none';
        
        // Reset hamburger animation
        const spans = mobileMenu.querySelectorAll('span');
        spans[0].style.transform = 'none';
        spans[1].style.opacity = '1';
        spans[2].style.transform = 'none';
    }
    
    if (currentScrollY > 100) {
        header.style.background = 'rgba(26, 26, 58, 0.95)';
        header.style.borderBottom = '1px solid rgba(99, 102, 241, 0.3)';
    } else {
        header.style.background = 'rgba(26, 26, 58, 0.8)';
        header.style.borderBottom = '1px solid rgba(99, 102, 241, 0.2)';
    }
    
    // Hide/show header on scroll
    if (currentScrollY > lastScrollY && currentScrollY > 200) {
        header.style.transform = 'translateY(-100%)';
    } else {
        header.style.transform = 'translateY(0)';
    }
    
    lastScrollY = currentScrollY;
});

// Intersection Observer for scroll animations
const observerOptions = {
    threshold: 0.1,
    rootMargin: '0px 0px -50px 0px'
};

const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
        if (entry.isIntersecting) {
            entry.target.classList.add('visible');
        }
    });
}, observerOptions);

// Add animation classes to elements
document.addEventListener('DOMContentLoaded', () => {
    // Services cards - add animate class only if we want scroll animation
    const serviceCards = document.querySelectorAll('.service-card');
    serviceCards.forEach((card, index) => {
        card.classList.add('fade-in', 'animate');
        card.style.animationDelay = `${index * 0.2}s`;
        observer.observe(card);
    });
    
    // About section
    const aboutText = document.querySelector('.about-text');
    const aboutVisual = document.querySelector('.about-visual');
    
    if (aboutText) {
        aboutText.classList.add('slide-in-left', 'animate');
        observer.observe(aboutText);
    }
    if (aboutVisual) {
        aboutVisual.classList.add('slide-in-right', 'animate');
        observer.observe(aboutVisual);
    }
    
    // Section headers
    const sectionHeaders = document.querySelectorAll('.section-header');
    sectionHeaders.forEach(header => {
        header.classList.add('fade-in', 'animate');
        observer.observe(header);
    });
});

// Mobile menu toggle
const mobileMenu = document.querySelector('.mobile-menu');
const navLinks = document.querySelector('.nav-links');
let isMenuOpen = false;

mobileMenu.addEventListener('click', () => {
    isMenuOpen = !isMenuOpen;
    
    if (isMenuOpen) {
        navLinks.style.display = 'flex';
        navLinks.style.flexDirection = 'column';
        navLinks.style.position = 'absolute';
        navLinks.style.top = '100%';
        navLinks.style.left = '0';
        navLinks.style.right = '0';
        navLinks.style.background = 'rgba(26, 26, 58, 0.95)';
        navLinks.style.padding = '2rem';
        navLinks.style.borderTop = '1px solid rgba(99, 102, 241, 0.3)';
        navLinks.style.backdropFilter = 'blur(20px)';
        
        // Animate hamburger
        const spans = mobileMenu.querySelectorAll('span');
        spans[0].style.transform = 'rotate(45deg) translate(5px, 5px)';
        spans[1].style.opacity = '0';
        spans[2].style.transform = 'rotate(-45deg) translate(7px, -6px)';
    } else {
        navLinks.style.display = 'none';
        
        // Reset hamburger
        const spans = mobileMenu.querySelectorAll('span');
        spans[0].style.transform = 'none';
        spans[1].style.opacity = '1';
        spans[2].style.transform = 'none';
    }
});

// Close mobile menu when clicking on a link (only on mobile)
navLinks.addEventListener('click', (e) => {
    if (e.target.classList.contains('nav-link') && window.innerWidth <= 768) {
        // Close the menu only on mobile
        isMenuOpen = false;
        navLinks.style.display = 'none';
        
        // Reset hamburger animation
        const spans = mobileMenu.querySelectorAll('span');
        spans[0].style.transform = 'none';
        spans[1].style.opacity = '1';
        spans[2].style.transform = 'none';
    }
});

// Close mobile menu when clicking outside (only on mobile)
document.addEventListener('click', (e) => {
    if (isMenuOpen && window.innerWidth <= 768 && !mobileMenu.contains(e.target) && !navLinks.contains(e.target)) {
        isMenuOpen = false;
        navLinks.style.display = 'none';
        
        // Reset hamburger animation
        const spans = mobileMenu.querySelectorAll('span');
        spans[0].style.transform = 'none';
        spans[1].style.opacity = '1';
        spans[2].style.transform = 'none';
    }
});

// Reset mobile menu on window resize
window.addEventListener('resize', () => {
    if (window.innerWidth > 768) {
        // Reset mobile menu when switching to desktop
        isMenuOpen = false;
        navLinks.style.display = '';
        navLinks.style.flexDirection = '';
        navLinks.style.position = '';
        navLinks.style.top = '';
        navLinks.style.left = '';
        navLinks.style.right = '';
        navLinks.style.background = '';
        navLinks.style.padding = '';
        navLinks.style.borderTop = '';
        navLinks.style.backdropFilter = '';
        
        // Reset hamburger animation
        const spans = mobileMenu.querySelectorAll('span');
        spans[0].style.transform = 'none';
        spans[1].style.opacity = '1';
        spans[2].style.transform = 'none';
    } else if (window.innerWidth <= 768 && !isMenuOpen) {
        // Hide menu on mobile when not open
        navLinks.style.display = 'none';
    }
});

// Parallax effect for hero orb
window.addEventListener('scroll', () => {
    const scrolled = window.pageYOffset;
    const techOrb = document.querySelector('.tech-orb');
    
    if (techOrb) {
        const rate = scrolled * -0.5;
        techOrb.style.transform = `translateY(${rate}px)`;
    }
});

// Dynamic particle generation
function createParticle() {
    const particle = document.createElement('div');
    particle.className = 'dynamic-particle';
    particle.style.cssText = `
        position: absolute;
        width: 2px;
        height: 2px;
        background: #7c3aed;
        border-radius: 50%;
        pointer-events: none;
        animation: particleFloat 6s linear infinite;
        left: ${Math.random() * 100}%;
        top: 100%;
        opacity: 0.6;
    `;
    
    document.querySelector('.bg-animation').appendChild(particle);
    
    // Remove particle after animation
    setTimeout(() => {
        particle.remove();
    }, 6000);
}

// Create particles periodically
setInterval(createParticle, 2000);

// Add CSS for dynamic particles
const style = document.createElement('style');
style.textContent = `
    @keyframes particleFloat {
        0% {
            transform: translateY(0) rotate(0deg);
            opacity: 0;
        }
        10% {
            opacity: 0.6;
        }
        90% {
            opacity: 0.6;
        }
        100% {
            transform: translateY(-100vh) rotate(360deg);
            opacity: 0;
        }
    }
`;
document.head.appendChild(style);

// Service card hover effects
document.querySelectorAll('.service-card').forEach(card => {
    card.addEventListener('mouseenter', () => {
        // Add subtle glow effect
        card.style.boxShadow = '0 20px 60px rgba(99, 102, 241, 0.3)';
    });
    
    card.addEventListener('mouseleave', () => {
        // Reset glow effect
        card.style.boxShadow = '';
    });
});

// Typing effect for hero title (optional enhancement)
function typeWriter(element, text, speed = 100) {
    let i = 0;
    element.innerHTML = '';
    
    function type() {
        if (i < text.length) {
            element.innerHTML += text.charAt(i);
            i++;
            setTimeout(type, speed);
        }
    }
    
    type();
}

// Initialize typing effect on load (uncomment if desired)
// document.addEventListener('DOMContentLoaded', () => {
//     const heroTitle = document.querySelector('.hero-title');
//     if (heroTitle) {
//         const originalText = heroTitle.textContent;
//         typeWriter(heroTitle, originalText, 50);
//     }
// });

// Performance optimization: Throttle scroll events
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

// Apply throttling to scroll events
window.addEventListener('scroll', throttle(() => {
    // Scroll-based animations can be added here
}, 16)); // ~60fps

// Easter egg: Konami code
let konamiCode = [];
const konamiSequence = [38, 38, 40, 40, 37, 39, 37, 39, 66, 65]; // ↑↑↓↓←→←→BA

document.addEventListener('keydown', (e) => {
    konamiCode.push(e.keyCode);
    
    if (konamiCode.length > konamiSequence.length) {
        konamiCode.shift();
    }
    
    if (konamiCode.join(',') === konamiSequence.join(',')) {
        // Activate special effect
        document.body.style.filter = 'hue-rotate(180deg)';
        setTimeout(() => {
            document.body.style.filter = '';
        }, 3000);
        
        konamiCode = [];
    }
});

console.log('🚀 Zendaya Technology - Site chargé avec succès!');
console.log('💜 Développé avec passion pour l\'innovation digitale');