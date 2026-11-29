const Task = require('../models/Task');
const User = require('../models/User');
const excelJS = require('exceljs');

// @desc    Export all tasks as an Excel file
// @route   GET /api/reports/export/tasks
// @access  Private (Admin)
const exportTasksReport = async (req, res) => {
  try {
    // Fetch tasks and populate assigned users
    const tasks = await Task.find().populate('assignedTo', 'name email').lean();

    const workbook = new excelJS.Workbook();
    const worksheet = workbook.addWorksheet('Tasks Report');

    worksheet.columns = [
      { header: 'Task ID', key: '_id', width: 25 },
      { header: 'Title', key: 'title', width: 30 },
      { header: 'Description', key: 'description', width: 50 },
      { header: 'Priority', key: 'priority', width: 15 },
      { header: 'Status', key: 'status', width: 20 },
      { header: 'Due Date', key: 'dueDate', width: 20 },
      { header: 'Assigned To', key: 'assignedTo', width: 40 },
    ];

    tasks.forEach((task) => {
      // Handle assigned users safely
      const assignedTo = (task.assignedTo || [])
        .filter(Boolean)
        .map(
          (user) => `${user.name || 'Unknown'} (${user.email || 'No email'})`
        )
        .join(', ');

      // dueDate is a String in your Task schema
      const dueDate = task.dueDate
        ? String(task.dueDate).split('T')[0]
        : 'Not Set';

      worksheet.addRow({
        _id: task._id.toString(),
        title: task.title || '',
        description: task.description || '',
        priority: task.priority || '',
        status: task.status || '',
        dueDate,
        assignedTo: assignedTo || 'Unassigned',
      });
    });

    // Style header row
    worksheet.getRow(1).font = { bold: true };
    worksheet.getRow(1).alignment = { vertical: 'middle' };

    // Set response headers
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );

    res.setHeader(
      'Content-Disposition',
      'attachment; filename="tasks_report.xlsx"'
    );

    // Write Excel file
    await workbook.xlsx.write(res);
    res.end();
  } catch (error) {
    console.error('Export Tasks Report Error:', error);

    if (!res.headersSent) {
      return res.status(500).json({
        message: 'Error exporting tasks',
        error: error.message,
      });
    }

    res.end();
  }
};

// @desc    Export user-task report as an Excel file
// @route   GET /api/reports/export/users
// @access  Private (Admin)
const exportUsersReport = async (req, res) => {
  try {
    const users = await User.find().select('name email _id').lean();
    const userTasks = await Task.find().populate(
      'assignedTo',
      'name email _id'
    );

    const userTaskMap = {};
    users.forEach((user) => {
      userTaskMap[user._id] = {
        name: user.name,
        email: user.email,
        taskCount: 0,
        pendingTasks: 0,
        inProgressTasks: 0,
        completedTasks: 0,
      };
    });

    userTasks.forEach((task) => {
      if (task.assignedTo) {
        task.assignedTo.forEach((assignedUser) => {
          if (userTaskMap[assignedUser._id]) {
            userTaskMap[assignedUser._id].taskCount += 1;
            if (task.status === 'Pending') {
              userTaskMap[assignedUser._id].pendingTasks += 1;
            } else if (task.status === 'In Progress') {
              userTaskMap[assignedUser._id].inProgressTasks += 1;
            } else if (task.status === 'Completed') {
              userTaskMap[assignedUser._id].completedTasks += 1;
            }
          }
        });
      }
    });

    const workbook = new excelJS.Workbook();
    const worksheet = workbook.addWorksheet('User Task Report');

    worksheet.columns = [
      { header: 'User Name', key: 'name', width: 30 },
      { header: 'Email', key: 'email', width: 40 },
      { header: 'Total Assigned Tasks', key: 'taskCount', width: 20 },
      { header: 'Pending Tasks', key: 'pendingTasks', width: 20 },
      {
        header: 'In Progress Tasks',
        key: 'inProgressTasks',
        width: 20,
      },
      { header: 'Completed Tasks', key: 'completedTasks', width: 20 },
    ];

    Object.values(userTaskMap).forEach((user) => {
      worksheet.addRow(user);
    });

    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="users_report.xlsx"'
    );

    return workbook.xlsx.write(res).then(() => {
      res.end();
    });
  } catch (error) {
    res
      .status(500)
      .json({ message: 'Error exporting tasks', error: error.message });
  }
};

module.exports = {
  exportTasksReport,
  exportUsersReport,
};
