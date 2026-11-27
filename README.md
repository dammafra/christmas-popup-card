# 🎄 Christmas Popup card

![Vite](https://img.shields.io/badge/Vite-B73BFE?style=for-the-badge&logo=vite&logoColor=FFD62E)
![TypeScript](https://img.shields.io/badge/typescript-%23007ACC.svg?style=for-the-badge&logo=typescript&logoColor=white)
![React](https://img.shields.io/badge/react-%2320232a.svg?style=for-the-badge&logo=react&logoColor=%2361DAFB)
![Three.js	](https://img.shields.io/badge/ThreeJs-black?style=for-the-badge&logo=three.js&logoColor=white)
![TailwindCSS](https://img.shields.io/badge/Tailwind_CSS-38B2AC?style=for-the-badge&logo=tailwind-css&logoColor=white)
![Vercel](https://img.shields.io/badge/vercel-%23000000.svg?style=for-the-badge&logo=vercel&logoColor=white)
![Blender](https://img.shields.io/badge/blender-%23F5792A.svg?style=for-the-badge&logo=blender&logoColor=white)

> 🥉 3rd place in the [Three.js Journey Challenge 021](https://threejs-journey.com/challenges/021-christmas-3)

> Try it live here 👉 [holidaywishes.dammafra.dev](https://holidaywishes.dammafra.dev)

Have you ever received a pop-up Christmas card? I wanted to convey the wonder of opening one through this digital experience.

You can also customize the text inside the card for sharing it with others to send a virtual greeting.

The model and animation were made in Blender by me, inspired by a real card, with AI generated textures.

The text animation is implemented with an algorithm inspired by Vara.js library, adapted for 3D, and employs the font SVG/JSON representation provided by the library itself.

The experience is optimized for mobile devices, providing a smooth and engaging experience on smartphones and tablets. It adapts to smaller screens, ensuring easy interaction and navigation on touch interfaces and can also be installed as PWA.

https://github.com/user-attachments/assets/a7ba26e6-64bc-4834-a015-ccf8530e91bb

## Technologies Used

- [React](https://react.dev/)
- [Typescript](https://www.typescriptlang.org/)
- [Tailwind](https://tailwindcss.com/)
- [@react-three/fiber](https://r3f.docs.pmnd.rs/getting-started/introduction)
- [@react-three/drei](https://drei.docs.pmnd.rs/getting-started/introduction)
- [@react-spring](https://www.react-spring.dev/)
- [zustand](https://zustand.docs.pmnd.rs/getting-started/introduction)
- [Blender](https://www.blender.org/)
- [Vara.js](https://vara.akzhy.com/)

## Setup

Use Node.js 20.19+ in the 20.x line, or Node.js 22.12+.

```bash
# Install the versions pinned in the lockfile
npm ci

# Run the local server at localhost:5173
npm run dev

# Lint and format with Oxlint and Oxfmt
npm run lint
npm run format

# Build for production in the dist/ directory
npm run build
```

## License

© 2025 Francesco Dammacco  
This project is licensed under the GNU Affero General Public License v3.0.  
See the [LICENSE](./LICENSE) file for details.
