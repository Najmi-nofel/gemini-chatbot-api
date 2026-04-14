const form = document.getElementById("chat-form");
const input = document.getElementById("user-input");
const chatBox = document.getElementById("chat-box");
const submitButton = form.querySelector('button[type="submit"]');

// Maintain conversation history for API
let conversation = [];
let isWaitingForResponse = false;

form.addEventListener("submit", async function (e) {
  e.preventDefault();

  const userMessage = input.value.trim();
  if (!userMessage) return;

  if (isWaitingForResponse) return;

  // Add user message to conversation history
  conversation.push({ role: "user", text: userMessage });

  // Display user message in chat
  appendMessage("user", userMessage);
  input.value = "";

  // Disable form while waiting for response
  isWaitingForResponse = true;
  submitButton.disabled = true;

  // Create placeholder for bot response
  const thinkingElement = appendMessage("bot", "Thinking...");

  try {
    // Send request to backend
    const response = await fetch("/api/chat", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ conversation }),
    });

    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }

    const data = await response.json();

    // Check if result exists
    if (!data.result) {
      throw new Error("No response received from server");
    }

    const botMessage = data.result;

    // Add bot response to conversation history
    conversation.push({ role: "model", text: botMessage });

    // Replace "Thinking..." with actual response and render markdown
    thinkingElement.innerHTML = markdownToHtml(botMessage);
    thinkingElement.classList.remove("error");
  } catch (error) {
    console.error("Error:", error);

    // Determine appropriate error message
    let errorMessage = "Failed to get response from server.";
    if (error instanceof TypeError) {
      errorMessage = "Network error. Please check your connection.";
    } else if (error.message === "No response received from server") {
      errorMessage = "Sorry, no response received.";
    }

    // Replace "Thinking..." with error message
    thinkingElement.textContent = errorMessage;
    thinkingElement.classList.add("error");
  } finally {
    // Re-enable form
    isWaitingForResponse = false;
    submitButton.disabled = false;
    input.focus();
  }
});

/**
 * Appends a message to the chat box
 * @param {string} sender - 'user' or 'bot'
 * @param {string} text - Message text
 * @returns {HTMLElement} - The created message element
 */
function appendMessage(sender, text) {
  const msg = document.createElement("div");
  msg.classList.add("message", sender);

  // For bot messages, render markdown as HTML; for user messages, plain text
  if (sender === "bot") {
    msg.innerHTML = markdownToHtml(text);
  } else {
    msg.textContent = text;
  }

  chatBox.appendChild(msg);
  chatBox.scrollTop = chatBox.scrollHeight;
  return msg;
}

/**
 * Converts markdown to HTML with proper formatting
 * Supports: bold (**text**), headings (#), numbered lists, bullet lists
 * @param {string} text - Markdown text
 * @returns {string} - HTML string
 */
function markdownToHtml(text) {
  // Escape HTML special characters first
  let html = text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");

  // Use placeholder to preserve **bold** markers during processing
  const boldPlaceholder = "___BOLD___";
  html = html.replace(/\*\*(.+?)\*\*/g, (match, content) => {
    return boldPlaceholder + content + boldPlaceholder;
  });

  // Process lines
  const lines = html.split("\n");
  let result = [];
  let inList = false;
  let listType = null;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();

    // Check for headings
    if (line.match(/^#{1,3}\s+/)) {
      if (inList) {
        result.push(`</${listType}>`);
        inList = false;
      }
      const level = line.match(/^#+/)[0].length;
      const heading = line.replace(/^#+\s+/, "");
      result.push(`<h${level}>${heading}</h${level}>`);
      continue;
    }

    // Check for numbered lists (1. item)
    if (line.match(/^\d+\.\s+/)) {
      if (!inList || listType !== "ol") {
        if (inList) result.push(`</${listType}>`);
        result.push("<ol>");
        inList = true;
        listType = "ol";
      }
      const content = line.replace(/^\d+\.\s+/, "");
      result.push(`<li>${content}</li>`);
      continue;
    }

    // Check for bullet lists (* or -)
    if (line.match(/^[\*\-]\s+/)) {
      if (!inList || listType !== "ul") {
        if (inList) result.push(`</${listType}>`);
        result.push("<ul>");
        inList = true;
        listType = "ul";
      }
      const content = line.replace(/^[\*\-]\s+/, "");
      result.push(`<li>${content}</li>`);
      continue;
    }

    // Regular paragraph
    if (line.length > 0) {
      if (inList) {
        result.push(`</${listType}>`);
        inList = false;
      }
      result.push(`<p>${line}</p>`);
    } else {
      if (inList) {
        result.push(`</${listType}>`);
        inList = false;
      }
    }
  }

  // Close any open list
  if (inList) {
    result.push(`</${listType}>`);
  }

  html = result.join("");

  // Now replace bold placeholders with <strong>
  html = html.replace(
    new RegExp(boldPlaceholder, "g"),
    (match, offset, string) => {
      const before = string.substring(0, offset);
      const openCount = (before.match(/___BOLD___/g) || []).length;
      return openCount % 2 === 0 ? "<strong>" : "</strong>";
    },
  );

  // Clean up - remove any leftover placeholders
  html = html.replace(/___BOLD___/g, "");

  return html;
}
