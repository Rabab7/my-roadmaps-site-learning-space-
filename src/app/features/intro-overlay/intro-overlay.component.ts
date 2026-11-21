import { Component, inject } from '@angular/core';
import { TrackerStoreService } from '../../core/services/tracker-store.service';

@Component({
  selector: 'app-intro-overlay',
  standalone: true,
  template: `
    @if (store.introVisible()) {
      <div
        class="intro-overlay"
        [class.is-leaving]="store.introLeaving()"
        role="dialog"
        aria-modal="true"
        aria-label="Welcome to Learning Space"
      >
        <div class="intro-ambient-grid" aria-hidden="true"></div>
        @for (key of [store.introRunKey()]; track key) {
          <div class="intro-stage">
            <div class="intro-illustration" aria-hidden="true">
              <svg viewBox="0 0 480 286" class="intro-svg" fill="none" xmlns="http://www.w3.org/2000/svg">
                <defs>
                  <radialGradient id="introGlow" cx="50%" cy="48%" r="50%">
                    <stop offset="0%" stop-color="#3b82f6" stop-opacity="0.28" />
                    <stop offset="100%" stop-color="#3b82f6" stop-opacity="0" />
                  </radialGradient>
                </defs>

                <circle cx="240" cy="146" r="126" fill="url(#introGlow)" />

                <!-- Phase 1: Scattered / Lost Topics -->
                <g class="tangled-group">
                  <g class="bubble b1">
                    <rect x="34" y="42" width="96" height="30" rx="8" class="bubble-box" />
                    <text x="82" y="61" text-anchor="middle" class="bubble-text">JS Basics?</text>
                  </g>
                  <g class="bubble b2">
                    <rect x="344" y="36" width="104" height="30" rx="8" class="bubble-box" />
                    <text x="396" y="55" text-anchor="middle" class="bubble-text">Algorithms?</text>
                  </g>
                  <g class="bubble b3">
                    <rect x="18" y="128" width="104" height="30" rx="8" class="bubble-box" />
                    <text x="70" y="147" text-anchor="middle" class="bubble-text">TypeScript?</text>
                  </g>
                  <g class="bubble b4">
                    <rect x="352" y="122" width="104" height="30" rx="8" class="bubble-box" />
                    <text x="404" y="141" text-anchor="middle" class="bubble-text">100+ Links!</text>
                  </g>
                  <g class="bubble b5">
                    <rect x="172" y="18" width="136" height="30" rx="8" class="bubble-box" />
                    <text x="240" y="37" text-anchor="middle" class="bubble-text">Where to start?</text>
                  </g>

                  <path d="M130 58 C170 92, 195 72, 218 112" class="chaos-line" />
                  <path d="M344 55 C304 95, 282 72, 260 112" class="chaos-line" />
                  <path d="M122 142 C164 128, 184 150, 208 135" class="chaos-line" />
                  <path d="M352 138 C312 125, 294 150, 270 135" class="chaos-line" />
                </g>

                <!-- Phase 2 & 3: Organized 5-Node Roadmap Arc -->
                <g class="clarity-group">
                  <path d="M58 94 C132 42, 348 42, 422 94" class="roadmap-arc" />
                  <g class="path-node n1">
                    <circle cx="58" cy="94" r="15" class="node-circle" />
                    <text x="58" y="98" text-anchor="middle" class="node-label">JS</text>
                  </g>
                  <g class="path-node n2">
                    <circle cx="148" cy="59" r="15" class="node-circle" />
                    <text x="148" y="63" text-anchor="middle" class="node-label">TS</text>
                  </g>
                  <g class="path-node n3">
                    <circle cx="240" cy="48" r="15" class="node-circle" />
                    <text x="240" y="52" text-anchor="middle" class="node-label">DS</text>
                  </g>
                  <g class="path-node n4">
                    <circle cx="332" cy="59" r="15" class="node-circle" />
                    <text x="332" y="63" text-anchor="middle" class="node-label">AL</text>
                  </g>
                  <g class="path-node n5">
                    <circle cx="422" cy="94" r="15" class="node-circle" />
                    <text x="422" y="98" text-anchor="middle" class="node-label">PS</text>
                  </g>
                </g>

                <!-- Desk & Laptop -->
                <rect x="132" y="220" width="216" height="10" rx="5" class="svg-desk" />
                <path d="M184 170 H296 L306 220 H174 Z" class="svg-laptop-back" />
                <rect x="193" y="176" width="94" height="38" rx="5" class="svg-laptop-screen" />
                <circle cx="240" cy="195" r="7" class="svg-laptop-glow" />

                <!-- Character -->
                <g class="character">
                  <path d="M200 220 C200 188, 280 188, 280 220 Z" class="char-shirt" />
                  <circle cx="240" cy="146" r="27" class="char-skin" />
                  <path d="M213 144 C213 119, 267 119, 267 144 C263 131, 246 127, 240 129 C232 127, 217 131, 213 144 Z" class="char-hair" />

                  <g class="face-confused">
                    <circle cx="230" cy="146" r="2.7" class="char-eye" />
                    <circle cx="250" cy="146" r="2.7" class="char-eye" />
                    <path d="M233 158 Q240 153 247 158" class="char-mouth" />
                    <text x="276" y="116" class="question-mark">?</text>
                  </g>

                  <g class="face-happy">
                    <path d="M225 146 Q230 140 235 146" class="char-eye-happy" />
                    <path d="M245 146 Q250 140 255 146" class="char-eye-happy" />
                    <path d="M230 155 Q240 165 250 155" class="char-mouth-happy" />
                    <circle cx="224" cy="152" r="3.2" class="char-cheek" />
                    <circle cx="256" cy="152" r="3.2" class="char-cheek" />
                  </g>
                </g>
              </svg>
            </div>

            <div class="intro-copy">
              <div class="intro-brand">
                <span class="intro-brand-mark">L</span>
                <span class="intro-brand-title">Learning Space</span>
              </div>
              <div class="intro-messages">
                <p class="intro-phase-1" dir="rtl">تايه وسط كورسات وروابط كتير ومش عارف تبدأ منين؟</p>
                <p class="intro-phase-2" dir="rtl">خريطتك الواضحة اتجهزت — ذاكر بخطوات مرتبة من البداية للاحتراف</p>
              </div>
            </div>

            <div class="intro-progress-wrap" aria-hidden="true">
              <div class="intro-progress-bar"></div>
            </div>

            <button type="button" class="intro-skip-btn" (click)="store.dismissIntroScene()">
              Enter Workspace →
            </button>
          </div>
        }
      </div>
    }
  `,
})
export class IntroOverlayComponent {
  readonly store = inject(TrackerStoreService);
}
