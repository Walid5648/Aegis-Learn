from fastapi import FastAPI, HTTPException, File, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
import os
import shutil
import json
import re

# The Classic LangChain Imports
from langchain_community.document_loaders import PyPDFLoader
from langchain.text_splitter import RecursiveCharacterTextSplitter
from langchain_community.embeddings import OllamaEmbeddings
from langchain_community.vectorstores import Chroma
from langchain_community.llms import Ollama
from langchain.chains import RetrievalQA
from langchain.prompts import PromptTemplate

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"], 
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Initialize Models
llm = Ollama(model="phi3")
embeddings = OllamaEmbeddings(model="nomic-embed-text")
vector_store = None

# --- Data Models ---
class QuestionRequest(BaseModel):
    question: str

class EvaluateRequest(BaseModel):
    topic: str
    student_answer: str

# --- Endpoints ---

@app.post("/upload-course")
async def upload_course(file: UploadFile = File(...)):
    """Reads a dynamically uploaded PDF and creates the Knowledge Vault."""
    global vector_store
    
    # 1. Save the uploaded file temporarily
    pdf_path = f"temp_{file.filename}"
    with open(pdf_path, "wb") as buffer:
        shutil.copyfileobj(file.file, buffer)

    try:
        # 2. Process the PDF
        loader = PyPDFLoader(pdf_path)
        docs = loader.load()
        text_splitter = RecursiveCharacterTextSplitter(chunk_size=1000, chunk_overlap=200)
        splits = text_splitter.split_documents(docs)

        # 3. Create the Vector Store
        vector_store = Chroma.from_documents(documents=splits, embedding=embeddings)
        
    finally:
        # 4. Clean up the temporary file so your server doesn't get cluttered
        if os.path.exists(pdf_path):
            os.remove(pdf_path)

    return {"message": f"Knowledge Vault loaded with {file.filename}! Ready for questions."}

@app.post("/ask")
async def ask_question(req: QuestionRequest):
    """Answers questions using the Classic RetrievalQA Chain."""
    global vector_store
    if vector_store is None:
        raise HTTPException(status_code=400, detail="Please initialize the course first.")

    prompt_template = """You are an intelligent but relatable Software Tutor. You use simplified language and eliminate academic jargon to explain concepts to your student. you respond with a short answer everytime while still providing the necessary information in your answer.
    Use the following pieces of course context to answer the student's question.
    If you cannot find the answer in the context, say 'I cannot find this in the course materials.' Do not hallucinate.

    Context:
    {context}

    Question: {question}
    Answer:"""
    
    PROMPT = PromptTemplate(template=prompt_template, input_variables=["context", "question"])

    qa_chain = RetrievalQA.from_chain_type(
        llm=llm,
        chain_type="stuff",
        retriever=vector_store.as_retriever(search_kwargs={"k": 3}),
        return_source_documents=False,
        chain_type_kwargs={"prompt": PROMPT}
    )

    response = qa_chain.invoke({"query": req.question})
    return {"answer": response["result"]}


@app.post("/evaluate")
async def evaluate_student(req: EvaluateRequest):
    """Evaluates a student's answer and generates a JSON Quest."""
    global vector_store
    if vector_store is None:
        raise HTTPException(status_code=400, detail="Please initialize the course first.")

    # 1. The Strict, "Anti-Typo" JSON Prompt
    # 1. The Strict, "Anti-Typo" JSON Prompt with Correctness Branching
    eval_prompt_template = """You are an encouraging and fair CS AI Tutor.
    Evaluate the student's answer against the Course Context.
    
    Context: {context}
    Topic: {topic}
    Student Answer: {question} 

    CRITICAL INSTRUCTIONS FOR GRADING:
    - IF THE ANSWER IS CORRECT: Set "knowledge_gap" to "None", write encouraging feedback in "description", and leave the "quiz" array completely EMPTY [].
    - IF THE ANSWER HAS A MISTAKE: Describe the mistake in "knowledge_gap" and generate 3 unique multiple-choice questions in the "quiz" array to help them learn.

    You MUST output ONLY valid JSON. Use double quotes for strings. NO trailing commas. NO markdown blocks (do not use ```json).
    
    Format exactly like this:
    {{
        "knowledge_gap": "None", 
        "quest_title": "Evaluation: [Topic]",
        "description": "Provide a 1-sentence feedback here.",
        "points": 50,
        "quiz": [
            {{
                "question": "<Generate real question 1 here>",
                "options": ["<Option A>", "<Option B>", "<Option C>", "<Option D>"],
                "correctIndex": 1
            }},
             {{
                "question": "<Generate real question 2 here>",
                "options": ["<Option A>", "<Option B>", "<Option C>", "<Option D>"],
                "correctIndex": 0
            }},
             {{
                "question": "<Generate real question 3 here>",
                "options": ["<Option A>", "<Option B>", "<Option C>", "<Option D>"],
                "correctIndex": 3
            }}
        ] 
    }}
    CRITICAL: If "knowledge_gap" is "None", the "quiz" array MUST be empty like this: "quiz": []
    """
    
    PROMPT = PromptTemplate(template=eval_prompt_template, input_variables=["context", "question"]).partial(topic=req.topic)

    qa_chain = RetrievalQA.from_chain_type(
        llm=llm,
        chain_type="stuff",
        retriever=vector_store.as_retriever(search_kwargs={"k": 3}),
        return_source_documents=False,
        chain_type_kwargs={"prompt": PROMPT}
    )

    raw_response = qa_chain.invoke({"query": req.student_answer})
    result_text = raw_response["result"].strip()
    
    # --- THE JSON SCRUBBER (Fixes Phi-3 formatting bugs) ---
    result_text = result_text.replace("```json", "").replace("```", "").strip()
    json_match = re.search(r'\{.*\}', result_text, re.DOTALL)
    
    if json_match:
        json_str = json_match.group(0)
        try:
            parsed_json = json.loads(json_str)
            print("✅ JSON SUCCESSFULLY PARSED FROM LLM!")
            return parsed_json
        except json.JSONDecodeError as e:
            print(f"❌ JSON PARSE ERROR: {e}")
            print(f"RAW BROKEN LLM OUTPUT:\n{json_str}")
            pass # Fall through to fallback
            
    # 4. The Safe Fallback
    print("⚠️ USING FALLBACK DUE TO LLM FAILURE.")
    return {
        "knowledge_gap": "Unable to determine exact gap due to complex answer.",
        "quest_title": "Review: " + req.topic,
        "description": "Please review the course materials.",
        "points": 50
    }

# Run with: uvicorn server:app --reload