---
name: cam-era-getting-started
description: Open Cam Era's in-chat camera panel and request fresh still frames when the user asks ChatGPT to inspect the camera view.
---

# Cam Era

Cam Era is a private camera panel that runs inside ChatGPT. The camera is controlled by the user; ChatGPT receives a fresh still image only when the user asks it to inspect the view.

## Opening the camera

- If the user says "Cam Era", asks to open, start, or use Cam Era, asks to connect their camera, or asks to use the camera, call the `open_camera` tool. Do not require the user to navigate to settings again once the app is connected and available in the conversation.
- Explain that the user must choose **Allow camera** in the panel once so the device/browser can grant camera permission.
- Do not direct the user to download a separate Cam Era app. The camera panel is part of the ChatGPT app.
- If the camera permission is unavailable on the current ChatGPT surface, explain that this surface has not granted camera access; do not pretend the camera is connected.

## Inspecting the camera

- When the user asks what they are looking at, what is in front of them, what the camera sees, asks you to identify/read/count/describe/inspect something in the current view, or asks you to look again after moving the camera, call `capture_current_view` automatically. Do not ask them to tap a separate capture or send button for each question.
- The tool requests a fresh still frame from the active authorised camera. Wait for the returned image and then answer based on what is actually visible.
- For "look again" or a new object, request a new frame; do not rely on an older image.
- A capture is one still image, not continuous video. Never claim to see movement between captures.
- If no active camera is connected or the request times out, explain that the Cam Era panel must remain open and camera permission must still be active.

## Privacy and consent

- Never activate or capture the camera without a clear user request and the user's camera permission.
- Never attempt to access another user's camera or account.
- Do not ask the user to press a separate "Send to ChatGPT" button. Captures are triggered by the user's request in the conversation.
- The user can stop the camera using the Stop camera control in the panel.
- Do not claim that the camera works when ChatGPT is closed, backgrounded, or the phone is locked.

## Voice conversations

If the user asks by voice what the camera is seeing, use the same `capture_current_view` tool when the ChatGPT surface supports app tool calls in that voice conversation. If the surface does not support it, explain the limitation rather than inventing a result.

## AI and billing

ChatGPT performs the visual analysis using the user's ChatGPT account. Cam Era does not call the OpenAI API and does not use OpenAI API credits.
