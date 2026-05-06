from flask import Flask, render_template

# Initialize Flask App
app = Flask(__name__)

# Route for the main page
@app.route('/')
def index():
    """
    Serves the single-page application.
    The HTML contains all the React logic and Canvas rendering code.
    """
    return render_template('index.html')

if __name__ == '__main__':
    # Run the app in debug mode
    # Dependencies: pip install flask
    app.run(debug=True, port=5000)
