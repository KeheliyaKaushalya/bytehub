import { supabase } from "./client";
import "./script.js";

document.addEventListener("DOMContentLoaded", async () => {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (session) {
    const { data: profile } = await supabase
      .from("user_profiles")
      .select("*")
      .eq("id", session.user.id)
      .single();
    if (!profile?.is_admin) {
      window.location.href = "index.html";
      return;
    }
    loadFAQs();
  } else {
    window.location.href = "index.html";
  }

  document
    .getElementById("admin-logout-btn")
    .addEventListener("click", async () => {
      await supabase.auth.signOut();
      window.location.href = "index.html";
    });
});

async function loadFAQs() {
  const { data: faqs, error } = await supabase
    .from("faqs")
    .select("*")
    .order("sort_order");
  if (error || !faqs) return;

  let html = `
                <button class="btn btn-primary" onclick="showAddFAQModal()" style="margin-bottom: 2rem;">
                    <i class="fa fa-plus"></i> Add New FAQ
                </button>
            `;

  if (faqs.length === 0) {
    html += "<p>No FAQs added yet. Click the button above to add one.</p>";
  } else {
    faqs.forEach((faq, index) => {
      html += `
                        <div style="background: #f9f9f9; padding: 1.5rem; border-radius: .5rem; margin-bottom: 1rem; border-left: 4px solid var(--green);">
                            <div style="display: flex; justify-content: space-between; align-items: start; margin-bottom: 1rem;">
                                <h4 style="font-size: 1.8rem; color: var(--black); flex: 1;">${escapeHtml(faq.question)}</h4>
                                <span style="font-size: 1.3rem; color: var(--light-color);">#${faq.sort_order || index + 1}</span>
                            </div>
                            <p style="font-size: 1.5rem; color: var(--light-color); margin-bottom: 1rem; line-height: 1.6;">${escapeHtml(faq.answer)}</p>
                            <div class="admin-table-actions">
                                <button class="btn btn-primary" onclick="editFAQAdmin('${faq.id}')" style="padding: 0.5rem 1.5rem; font-size: 1.3rem;"><i class="fa fa-edit"></i> Edit</button>
                                <button class="btn btn-danger" onclick="deleteFAQAdmin('${faq.id}')" style="padding: 0.5rem 1.5rem; font-size: 1.3rem;"><i class="fa fa-trash"></i> Delete</button>
                            </div>
                        </div>
                    `;
    });
  }

  document.getElementById("admin-faqs-container").innerHTML = html;
}

function showAddFAQModal() {
  const modal = document.createElement("div");
  modal.className = "modal-overlay active";
  modal.innerHTML = `
                <div class="modal">
                    <span class="modal-close" onclick="this.closest('.modal-overlay').remove()">&times;</span>
                    <h2>Add New FAQ</h2>
                    <form id="faq-form">
                        <div class="form-group">
                            <label>Question</label>
                            <input type="text" id="faq-question" required placeholder="Type the question">
                        </div>
                        <div class="form-group">
                            <label>Answer</label>
                            <textarea id="faq-answer" rows="4" required placeholder="Type the answer"></textarea>
                        </div>
                        <div class="form-group">
                            <label>Sort Order</label>
                            <input type="number" id="faq-order" value="1" min="1">
                        </div>
                        <button type="submit" class="btn btn-primary">Add FAQ</button>
                    </form>
                </div>
            `;
  document.body.appendChild(modal);

  document.getElementById("faq-form").onsubmit = async (e) => {
    e.preventDefault();
    const { error } = await supabase.from("faqs").insert([
      {
        question: document.getElementById("faq-question").value,
        answer: document.getElementById("faq-answer").value,
        sort_order: document.getElementById("faq-order").value,
      },
    ]);

    if (error) {
      showAlert("Error adding FAQ", "error");
    } else {
      showAlert("FAQ added successfully", "success");
      modal.remove();
      loadFAQs();
    }
  };
}

async function editFAQAdmin(faqId) {
  const { data: faq } = await supabase
    .from("faqs")
    .select("*")
    .eq("id", faqId)
    .single();
  if (!faq) return;

  const modal = document.createElement("div");
  modal.className = "modal-overlay active";
  modal.innerHTML = `
                <div class="modal">
                    <span class="modal-close" onclick="this.closest('.modal-overlay').remove()">&times;</span>
                    <h2>Edit FAQ</h2>
                    <form id="faq-edit-form">
                        <div class="form-group">
                            <label>Question</label>
                            <input type="text" id="faq-question" value="${escapeHtml(faq.question)}" required>
                        </div>
                        <div class="form-group">
                            <label>Answer</label>
                            <textarea id="faq-answer" rows="4" required>${escapeHtml(faq.answer)}</textarea>
                        </div>
                        <div class="form-group">
                            <label>Sort Order</label>
                            <input type="number" id="faq-order" value="${faq.sort_order || 1}" min="1">
                        </div>
                        <button type="submit" class="btn btn-primary">Update FAQ</button>
                    </form>
                </div>
            `;
  document.body.appendChild(modal);

  document.getElementById("faq-edit-form").onsubmit = async (e) => {
    e.preventDefault();
    const { error } = await supabase
      .from("faqs")
      .update({
        question: document.getElementById("faq-question").value,
        answer: document.getElementById("faq-answer").value,
        sort_order: document.getElementById("faq-order").value,
      })
      .eq("id", faqId);

    if (error) {
      showAlert("Error updating FAQ", "error");
    } else {
      showAlert("FAQ updated successfully", "success");
      modal.remove();
      loadFAQs();
    }
  };
}

async function deleteFAQAdmin(faqId) {
  if (!confirm("Are you sure you want to delete this FAQ?")) return;

  const { error } = await supabase.from("faqs").delete().eq("id", faqId);
  if (error) {
    showAlert("Error deleting FAQ", "error");
  } else {
    showAlert("FAQ deleted", "success");
    loadFAQs();
  }
}

Object.assign(window, {
  loadFAQs,
  showAddFAQModal,
  editFAQAdmin,
  deleteFAQAdmin,
});
