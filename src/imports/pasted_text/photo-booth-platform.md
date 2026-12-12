Design a modern, premium, interactive web-based Photo Booth platform inspired by the uploaded reference image. The platform will allow users to capture exactly 3 photos and automatically generate a long vertical photo strip with three photo frames, a customizable branded background, decorative graphics, campaign logo, and sponsor logo.

The interface must be extremely simple, fast, touch-friendly, and suitable for tablets, event kiosks, mobile devices, and desktop browsers.

PROJECT STRUCTURE

Create two separate experiences:

1. User Photo Booth
2. Admin Panel

━━━━━━━━━━━━━━━━━━━━━━
1. USER PHOTO BOOTH JOURNEY
━━━━━━━━━━━━━━━━━━━━━━

Keep the journey short and show only one main action per screen.

Screen 1 — Welcome Screen
- Large campaign logo
- Attractive photo-strip preview inspired by the reference
- Heading: “Create Your Photo Strip”
- Supporting text: “Capture three photos and create your personalized photo strip.”
- Large primary button: “Start”
- Optional language selector
- Subtle animated camera flashes, floating photo strips, light particles, or gradient shapes
- Full-screen kiosk-friendly layout

Screen 2 — User Information
- Simple form with:
  - Full name
  - Mobile number
- Consent checkbox for photo capture and storage
- Large “Continue” button
- Include a progress indicator:
  Information → Photos → Result

Screen 3 — Camera Permission
- Friendly camera illustration
- Short camera access instruction
- Primary button: “Allow Camera”
- Show clear camera permission error state
- Secondary option to retry camera access

Screen 4 — Capture Photo 1
- Large live camera preview
- Face-positioning guide
- Text: “Photo 1 of 3”
- Large circular capture button
- 3-second animated countdown
- Camera flash animation
- Clear instruction: “Look at the camera and pose!”

Screen 5 — Photo Review
- Show the captured image
- Two large actions:
  - Retake
  - Use This Photo
- Keep the interface uncluttered

Repeat the same experience for Photo 2 and Photo 3.
Show different pose suggestions before every capture:
- Photo 1: Smile
- Photo 2: Fun Pose
- Photo 3: Signature Pose

Screen 6 — Generating Screen
- Animated preview of three photos entering the strip template
- Progress animation
- Text: “Creating your photo strip…”
- Use playful but premium micro-interactions
- Do not show unnecessary technical information

Screen 7 — Final Result
- Display the complete vertical photo strip prominently
- The strip should contain:
  - Three vertically arranged photos
  - Custom template background
  - Campaign logo
  - Sponsor or company logo
  - Decorative graphic elements
  - Optional user name
  - Optional event or campaign title
- Default output ratio should support approximately 600 × 1800 px
- Provide large actions:
  - Download
  - Print
  - Scan QR to Download
  - Take New Photos
- Show a dynamically generated QR code beside the result
- Add a success message: “Your Photo Strip is Ready!”

Screen 8 — Thank You / Reset
- Thank-you message
- Small result preview
- Automatic kiosk reset countdown
- Button: “Create Another Photo Strip”

━━━━━━━━━━━━━━━━━━━━━━
2. ADMIN PANEL
━━━━━━━━━━━━━━━━━━━━━━

Create a clean, scalable dashboard that allows non-technical staff to manage the Photo Booth.

Admin Login
- Email
- Password
- Forgot password
- Secure and professional login layout

Dashboard Overview
Show summary cards:
- Total photo sessions
- Total strips generated
- Downloads
- Prints
- Today’s sessions
- Active template

Add a simple activity chart for daily photo sessions.

Template Management
Create a visual template editor with:

- Upload photo-strip background
- Recommended size: 600 × 1800 px
- Upload campaign logo
- Upload sponsor logo
- Replace or remove uploaded assets
- Drag, resize, rotate, and reposition logos
- Adjust logo opacity
- Set logo alignment
- Define three photo-frame positions
- Resize and reposition each photo frame
- Select frame shape:
  - Rectangle
  - Rounded rectangle
  - Polaroid
- Adjust frame border, radius, spacing, and shadow
- Add text elements
- Customize:
  - Campaign name
  - Event name
  - Footer text
  - User name placement
- Select font, size, alignment, and style
- Change background colours
- Add decorative PNG or SVG elements
- Show safe-area guides and crop boundaries
- Live preview using three sample photos
- Desktop and mobile preview
- Save as draft
- Publish template
- Duplicate template
- Archive template

Template List
Display templates as visual cards with:
- Thumbnail
- Template name
- Status: Draft, Active, Archived
- Last updated date
- Edit
- Duplicate
- Preview
- Activate
- Delete

Only one template can be active at a time.

Logo Management
- Upload main logo
- Upload sponsor logo
- Transparent PNG and SVG support
- Preview logo on light and dark backgrounds
- Set default size and position
- Enable or disable individual logos

Photo Session Management
Create a table containing:
- Session ID
- User name
- Phone number
- Date and time
- Strip preview
- Download status
- Print status
- Actions: View, Download, Delete

Allow admins to:
- Search sessions
- Filter by date
- Export CSV
- Download generated strips
- Delete individual sessions
- Bulk delete sessions

Settings
Include:
- Booth name
- Default language
- Countdown duration
- Automatic reset duration
- Enable or disable user information form
- Enable or disable download
- Enable or disable QR code
- Enable or disable printing
- Photo retention duration
- Camera mirroring
- Image quality
- Output resolution
- Privacy and consent text

━━━━━━━━━━━━━━━━━━━━━━
VISUAL DESIGN DIRECTION
━━━━━━━━━━━━━━━━━━━━━━

Use the uploaded photo-strip reference as visual inspiration, especially:
- Long vertical strip format
- Three stacked photo areas
- Bold campaign branding
- Decorative geometric elements
- Colourful branded backgrounds
- Clean white outline around the strip
- Slightly tilted photo-strip presentation
- Layered photo strips for the welcome screen

The design should feel:
- Premium
- Youthful
- Fun
- Interactive
- Event-ready
- Modern
- Easy to understand
- Highly visual without becoming cluttered

Use:
- Soft gradients
- Rounded cards
- Subtle glassmorphism
- Smooth shadows
- Large touch targets
- Micro-animations
- Camera flash effects
- Animated progress indicators
- Floating photo-strip mockups
- Modern sans-serif typography

Avoid:
- Complicated navigation
- Small buttons
- Long forms
- Too many actions on one screen
- Generic corporate dashboard styling
- Excessive text

━━━━━━━━━━━━━━━━━━━━━━
RESPONSIVE REQUIREMENTS
━━━━━━━━━━━━━━━━━━━━━━

Create separate responsive layouts for:
- Tablet kiosk: 1080 × 1920
- Desktop: 1440 × 1024
- Mobile: 390 × 844
- Admin dashboard: 1440 × 1024

The Photo Booth should prioritize portrait orientation, full-screen camera usage, and large touch-friendly controls.

Create all major screens, reusable components, component variants, button states, loading states, permission errors, camera errors, empty states, confirmation modals, and success messages.

Use Auto Layout, reusable components, consistent spacing, design tokens, and a scalable design system.