import type { Config } from "tailwindcss";
import animate from "tailwindcss-animate";

export default {
	darkMode: ["class"],
	content: [
		"./pages/**/*.{ts,tsx}",
		"./components/**/*.{ts,tsx}",
		"./app/**/*.{ts,tsx}",
		"./src/**/*.{ts,tsx}",
	],
	prefix: "",
	theme: {
		container: {
			center: true,
			padding: '2rem',
			screens: {
				'2xl': '1400px'
			}
		},
		extend: {
			fontFamily: {
				sans: ["-apple-system", "BlinkMacSystemFont", "SF Pro Text", "Inter Variable", "Inter", "ui-sans-serif", "system-ui", "sans-serif"],
				display: ["-apple-system", "BlinkMacSystemFont", "SF Pro Display", "Inter Variable", "Inter", "ui-sans-serif", "system-ui", "sans-serif"],
				mono: ["SF Mono", "ui-monospace", "JetBrains Mono Variable", "JetBrains Mono", "SFMono-Regular", "Menlo", "monospace"],
			},
			fontSize: {
				// The type scale in DESIGN.md §3; nothing outside it in new code.
				display: ["4rem", { lineHeight: "1.04", fontWeight: "700", letterSpacing: "-0.035em" }],
				h1: ["1.75rem", { lineHeight: "1.15", fontWeight: "700", letterSpacing: "-0.022em" }],
				h2: ["1.25rem", { lineHeight: "1.3", fontWeight: "600", letterSpacing: "-0.017em" }],
				h3: ["1rem", { lineHeight: "1.4", fontWeight: "600" }],
				body: ["0.875rem", { lineHeight: "1.55" }],
				small: ["0.75rem", { lineHeight: "1.45", fontWeight: "500" }],
				figure: ["1.75rem", { lineHeight: "1.1", fontWeight: "600" }],
			},
			boxShadow: {
				pop: "var(--shadow-pop)",
			},
			colors: {
				border: 'hsl(var(--border))',
				input: 'hsl(var(--input))',
				ring: 'hsl(var(--ring))',
				background: 'hsl(var(--background))',
				foreground: 'hsl(var(--foreground))',
				primary: {
					DEFAULT: 'hsl(var(--primary))',
					foreground: 'hsl(var(--primary-foreground))',
				},
				secondary: {
					DEFAULT: 'hsl(var(--secondary))',
					foreground: 'hsl(var(--secondary-foreground))'
				},
				destructive: {
					DEFAULT: 'hsl(var(--destructive))',
					foreground: 'hsl(var(--destructive-foreground))'
				},
				muted: {
					DEFAULT: 'hsl(var(--muted))',
					foreground: 'hsl(var(--muted-foreground))'
				},
				accent: {
					DEFAULT: 'hsl(var(--accent))',
					foreground: 'hsl(var(--accent-foreground))'
				},
				popover: {
					DEFAULT: 'hsl(var(--popover))',
					foreground: 'hsl(var(--popover-foreground))'
				},
				card: {
					DEFAULT: 'hsl(var(--card))',
					foreground: 'hsl(var(--card-foreground))'
				},
				sidebar: {
					DEFAULT: 'hsl(var(--sidebar-background))',
					foreground: 'hsl(var(--sidebar-foreground))',
					primary: 'hsl(var(--sidebar-primary))',
					'primary-foreground': 'hsl(var(--sidebar-primary-foreground))',
					accent: 'hsl(var(--sidebar-accent))',
					'accent-foreground': 'hsl(var(--sidebar-accent-foreground))',
					border: 'hsl(var(--sidebar-border))',
					ring: 'hsl(var(--sidebar-ring))'
				},
				verified: {
					DEFAULT: 'hsl(var(--verified))',
					foreground: 'hsl(var(--verified-foreground))'
				},
				danger: 'hsl(var(--danger))',
				warning: 'hsl(var(--warning))',
				info: 'hsl(var(--info))',
				link: 'hsl(var(--link))',
				sys: {
					red: 'hsl(var(--red))',
					orange: 'hsl(var(--orange))',
					yellow: 'hsl(var(--yellow))',
					green: 'hsl(var(--green))',
					mint: 'hsl(var(--mint))',
					teal: 'hsl(var(--teal))',
					cyan: 'hsl(var(--cyan))',
					blue: 'hsl(var(--blue))',
					indigo: 'hsl(var(--indigo))',
					purple: 'hsl(var(--purple))',
					pink: 'hsl(var(--pink))'
				},
				chart: {
					1: 'hsl(var(--chart-1))',
					2: 'hsl(var(--chart-2))',
					3: 'hsl(var(--chart-3))',
					4: 'hsl(var(--chart-4))',
					5: 'hsl(var(--chart-5))',
					grid: 'hsl(var(--chart-grid))',
					primary: 'hsl(var(--chart-primary))',
					secondary: 'hsl(var(--chart-secondary))',
					tertiary: 'hsl(var(--chart-tertiary))',
					quaternary: 'hsl(var(--chart-quaternary))',
					success: 'hsl(var(--chart-success))',
					warning: 'hsl(var(--chart-warning))',
					error: 'hsl(var(--chart-error))'
				}
			},
			borderRadius: {
				lg: 'var(--radius)',
				md: 'calc(var(--radius) - 2px)',
				sm: 'calc(var(--radius) - 4px)'
			},
			keyframes: {
				'accordion-down': {
					from: {
						height: '0'
					},
					to: {
						height: 'var(--radix-accordion-content-height)'
					}
				},
				'accordion-up': {
					from: {
						height: 'var(--radix-accordion-content-height)'
					},
					to: {
						height: '0'
					}
				},
				'fade-up': {
					from: { opacity: '0', transform: 'translateY(14px)', filter: 'blur(4px)' },
					to: { opacity: '1', transform: 'translateY(0)', filter: 'blur(0)' }
				},
				'fade-in': {
					from: { opacity: '0' },
					to: { opacity: '1' }
				},
				'pop-in': {
					from: { opacity: '0', transform: 'scale(0.96)' },
					to: { opacity: '1', transform: 'scale(1)' }
				},
				'ledger-ping': {
					'0%': { transform: 'scale(1)', opacity: '0.7' },
					'100%': { transform: 'scale(2.6)', opacity: '0' }
				},
				'pulse-ring': {
					'0%': { boxShadow: '0 0 0 0 hsl(var(--ring) / 0.45)' },
					'70%': { boxShadow: '0 0 0 10px hsl(var(--ring) / 0)' },
					'100%': { boxShadow: '0 0 0 0 hsl(var(--ring) / 0)' }
				}
			},
			animation: {
				'accordion-down': 'accordion-down 0.2s ease-out',
				'accordion-up': 'accordion-up 0.2s ease-out',
				'fade-up': 'fade-up 0.5s cubic-bezier(0.16, 1, 0.3, 1) both',
				'fade-in': 'fade-in 0.25s ease-out both',
				'pop-in': 'pop-in 0.25s cubic-bezier(0.16, 1, 0.3, 1) both',
				'pulse-ring': 'pulse-ring 1.8s cubic-bezier(0.4, 0, 0.6, 1) infinite',
				'ledger-ping': 'ledger-ping 0.6s ease-out 1'
			}
		}
	},
	plugins: [animate],
} satisfies Config;
