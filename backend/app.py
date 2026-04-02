import os
import requests
from flask import Flask, request, jsonify, Response, stream_with_context
from flask_cors import CORS
from dotenv import load_dotenv

load_dotenv()

app = Flask(__name__)
# Enable CORS for frontend running on a different port or local file
CORS(app)

OPENROUTER_API_URL = "https://openrouter.ai/api/v1/chat/completions"

@app.route('/chat', methods=['POST'])
def chat():
    data = request.json
    messages = data.get('messages', [])
    model = data.get('model', 'openai/gpt-3.5-turbo')
    user_api_key = data.get('apiKey')
    
    # Inject system prompt for Math Formulas so KaTeX can render them properly
    system_prompt = {
        "role": "system",
        "content": "You are a helpful AI assistant. IMPORTANT: Whenever you write ANY mathematical formulas or equations, you absolutely MUST use ONLY `$$` (double dollar signs) to enclose them on a new line for display math, and ONLY `$` (single dollar sign) for inline math. NEVER use `\\[`, `\\]`, `\\(`, `\\)` or plain brackets `[ ]` for math. Example block math:\n$$\nE = mc^2\n$$"
    }
    if not messages or messages[0].get("role") != "system":
        messages.insert(0, system_prompt)
    
    # Priority: User Key (for Model 2 & 3) > Default Key (for Model 1)
    api_key = user_api_key if user_api_key else os.getenv("OPENROUTER_API_KEY")
    
    if not api_key:
        return jsonify({"error": "No API key provided."}), 400

    headers = {
        "Authorization": f"Bearer {api_key}",
        "HTTP-Referer": "http://localhost:5000",
        "X-Title": "ChatGPT Clone",
        "Content-Type": "application/json"
    }
    
    payload = {
        "model": model,
        "messages": messages,
        "stream": True,
        "temperature": 0.5,           # Helps prevent crazy/gibberish outputs
        "frequency_penalty": 0.3,     # Penalizes repeated tokens (fixes the repeating issue)
        "presence_penalty": 0.3       # Encourages bringing up new topics
    }
    
    def generate():
        try:
            # We must forward the Server-Sent Events strictly
            with requests.post(OPENROUTER_API_URL, headers=headers, json=payload, stream=True) as resp:
                if resp.status_code != 200:
                    yield f"data: {{\"error\": \"API Error {resp.status_code}\"}}\n\n"
                    return
                for line in resp.iter_lines():
                    if line:
                        yield f"{line.decode('utf-8')}\n\n"
        except requests.exceptions.RequestException as e:
            yield f"data: {{\"error\": \"{str(e)}\"}}\n\n"

    return Response(stream_with_context(generate()), content_type='text/event-stream')

if __name__ == '__main__':
    app.run(debug=True, port=5000)
